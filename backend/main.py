import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import Optional

from models.dataset import generate_dispatch_dataset
from models.survival import WaitTimeSurvivalModel, FEATURE_COLS
from models.dispatch import DispatchEngine
from models.simulation import SimulationEngine
from models.schemas import (
    PredictWaitRequest, RecommendShovelRequest,
    SimulateRequest, DispatchAllRequest,
)

logger = logging.getLogger("uvicorn.error")

model = WaitTimeSurvivalModel()
dispatch_engine: Optional[DispatchEngine] = None
simulation_engine: Optional[SimulationEngine] = None
dataset = None
trucks_df = None
shovels_df = None
model_stats = {}
dashboard_cache = None


def _build_dashboard():
    global dashboard_cache
    served = dataset[dataset["event_observed"] == 1]
    avg_wait = round(float(served["time_to_service"].mean()), 2)
    avg_cycle = round(float(served["cycle_time"].mean()), 2)
    total_records = len(dataset)
    throughput = round(total_records / (avg_cycle / 60) / (total_records / len(trucks_df)), 1) if avg_cycle > 0 else 0

    shovel_stats = {}
    for sid in shovels_df["shovel_id"]:
        sub = dataset[dataset["shovel_id"] == sid]
        served_sub = sub[sub["event_observed"] == 1]
        shovel_stats[sid] = {
            "avg_wait": round(float(served_sub["time_to_service"].mean()), 2) if len(served_sub) > 0 else 0,
            "avg_queue": round(float(sub["queue_length"].mean()), 2),
            "total_loads": len(served_sub),
            "utilization_pct": round(len(sub) / max(total_records, 1) * 100, 1),
        }

    bottleneck = max(shovel_stats, key=lambda s: shovel_stats[s]["avg_wait"]) if shovel_stats else None

    dispatch_result = dispatch_engine.dispatch_all_trucks(trucks_df)

    dashboard_cache = {
        "kpis": {
            "avg_wait_time": avg_wait,
            "avg_cycle_time": avg_cycle,
            "throughput_cycles_per_hour": throughput,
            "total_trucks": len(trucks_df),
            "total_shovels": len(shovels_df),
            "total_records": total_records,
            "bottleneck_shovel": bottleneck,
        },
        "shovel_stats": shovel_stats,
        "dispatch_summary": dispatch_result["summary"],
        "model_info": model_stats,
    }


@asynccontextmanager
async def lifespan(app: FastAPI):
    global dataset, trucks_df, shovels_df, model_stats, dispatch_engine, simulation_engine
    logger.info("Generating synthetic dispatch dataset...")
    dataset, trucks_df, shovels_df = generate_dispatch_dataset(
        n_trucks=30, n_shovels=6, n_records=12000, seed=42,
    )
    logger.info(f"Dataset: {len(dataset)} records, {trucks_df.shape[0]} trucks, {shovels_df.shape[0]} shovels")

    logger.info("Training survival model...")
    model_stats = model.fit(dataset)
    logger.info(f"Model trained. C-index: {model_stats['c_index']}")

    dispatch_engine = DispatchEngine(model, shovels_df, dataset)
    simulation_engine = SimulationEngine(model, dispatch_engine, trucks_df, shovels_df, dataset)

    logger.info("Building dashboard cache...")
    _build_dashboard()
    logger.info("Ready.")
    yield


app = FastAPI(
    title="Haul Truck Dispatch API",
    description="Survival-analysis-driven dispatch optimization for mining haul trucks",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    return {"status": "ok", "model_trained": model.cox_model is not None}


@app.get("/api/dashboard")
async def dashboard():
    return dashboard_cache


@app.get("/api/trucks")
async def list_trucks():
    return trucks_df.to_dict(orient="records")


@app.get("/api/shovels")
async def list_shovels():
    records = shovels_df.to_dict(orient="records")
    for rec in records:
        sid = rec["shovel_id"]
        if dashboard_cache and sid in dashboard_cache["shovel_stats"]:
            rec.update(dashboard_cache["shovel_stats"][sid])
    return records


@app.post("/api/predict_wait_time")
async def predict_wait_time(req: PredictWaitRequest):
    features = model.build_features(
        distance=req.distance_km,
        queue_length=req.queue_length,
        payload=req.payload_tons,
        traffic_index=req.traffic_index,
        shovel_productivity=req.shovel_productivity,
        shift=req.shift,
    )
    return model.predict_wait_time(features)


@app.post("/api/recommend_shovel")
async def recommend_shovel(req: RecommendShovelRequest):
    return dispatch_engine.recommend_shovel(
        truck_id=req.truck_id,
        payload=req.payload,
        traffic_index=req.traffic_index,
        shift=req.shift,
        current_x=req.current_x,
        current_y=req.current_y,
        queue_override=req.queue_override,
    )


@app.post("/api/dispatch_all")
async def dispatch_all(req: DispatchAllRequest):
    return dispatch_engine.dispatch_all_trucks(
        trucks_df,
        traffic_index=req.traffic_index,
        shift=req.shift,
        queue_override=req.queue_override,
    )


@app.post("/api/simulate")
async def simulate(req: SimulateRequest):
    return simulation_engine.simulate(
        n_trucks=req.n_trucks,
        traffic_index=req.traffic_index,
        shift=req.shift,
        shovel_productivity_modifier=req.shovel_productivity_modifier,
        queue_modifier=req.queue_modifier,
        disabled_shovels=req.disabled_shovels,
    )


@app.get("/api/km_curve")
async def km_curve(shovel_id: Optional[str] = None):
    return model.get_km_curve(shovel_id)


@app.get("/api/shovel_km_curves")
async def all_shovel_km_curves():
    return model.get_all_shovel_km_curves()


@app.get("/api/model_info")
async def model_info():
    return model_stats
