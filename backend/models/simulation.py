import numpy as np
import pandas as pd
from typing import Dict, Optional
from models.survival import WaitTimeSurvivalModel
from models.dispatch import DispatchEngine


class SimulationEngine:
    def __init__(self, model: WaitTimeSurvivalModel, dispatch: DispatchEngine,
                 trucks_df: pd.DataFrame, shovels_df: pd.DataFrame, dataset: pd.DataFrame):
        self.model = model
        self.dispatch = dispatch
        self.trucks_df = trucks_df
        self.shovels_df = shovels_df
        self.dataset = dataset

    def simulate(
        self,
        n_trucks: Optional[int] = None,
        traffic_index: float = 0.5,
        shift: str = "day",
        shovel_productivity_modifier: float = 1.0,
        queue_modifier: float = 1.0,
        disabled_shovels: Optional[list] = None,
    ) -> Dict:
        sim_trucks = self.trucks_df.copy()
        if n_trucks is not None and n_trucks != len(sim_trucks):
            if n_trucks > len(sim_trucks):
                extra = n_trucks - len(sim_trucks)
                rng = np.random.RandomState(99)
                for i in range(extra):
                    base = sim_trucks.iloc[rng.randint(0, len(sim_trucks))].copy()
                    base["truck_id"] = f"TRK-SIM-{i+1:03d}"
                    sim_trucks = pd.concat([sim_trucks, pd.DataFrame([base])], ignore_index=True)
            else:
                sim_trucks = sim_trucks.iloc[:n_trucks].copy()

        sim_shovels = self.shovels_df.copy()
        if disabled_shovels:
            sim_shovels = sim_shovels[~sim_shovels["shovel_id"].isin(disabled_shovels)].copy()
        sim_shovels["productivity"] = (sim_shovels["productivity"] * shovel_productivity_modifier).astype(int)

        base_queues = {}
        for _, s in self.shovels_df.iterrows():
            sid = s["shovel_id"]
            base_q = self.dataset[self.dataset["shovel_id"] == sid]["queue_length"].mean()
            base_queues[sid] = base_q

        sim_queues = {}
        trucks_per_shovel = len(sim_trucks) / max(len(sim_shovels), 1)
        base_trucks_per_shovel = len(self.trucks_df) / max(len(self.shovels_df), 1)
        fleet_ratio = trucks_per_shovel / max(base_trucks_per_shovel, 1)

        for sid in sim_shovels["shovel_id"]:
            base_q = base_queues.get(sid, 3)
            adjusted_q = base_q * fleet_ratio * queue_modifier / max(shovel_productivity_modifier, 0.5)
            sim_queues[sid] = max(0, int(round(adjusted_q)))

        sim_dispatch = DispatchEngine(self.model, sim_shovels, self.dataset)
        result = sim_dispatch.dispatch_all_trucks(
            sim_trucks,
            traffic_index=traffic_index,
            shift=shift,
            queue_override=sim_queues,
        )

        baseline = self.dispatch.dispatch_all_trucks(
            self.trucks_df,
            traffic_index=0.5,
            shift="day",
        )

        return {
            "simulated": result,
            "baseline": baseline["summary"],
            "parameters": {
                "n_trucks": len(sim_trucks),
                "n_shovels": len(sim_shovels),
                "traffic_index": traffic_index,
                "shift": shift,
                "shovel_productivity_modifier": shovel_productivity_modifier,
                "queue_modifier": queue_modifier,
                "disabled_shovels": disabled_shovels or [],
                "simulated_queues": sim_queues,
            },
            "impact": {
                "avg_wait_change": round(
                    result["summary"]["avg_wait_time"] - baseline["summary"]["avg_wait_time"], 2
                ),
                "throughput_change": round(
                    result["summary"]["throughput_cycles_per_hour"] - baseline["summary"]["throughput_cycles_per_hour"], 1
                ),
                "idle_time_change": round(
                    result["summary"]["total_idle_time"] - baseline["summary"]["total_idle_time"], 2
                ),
            },
        }
