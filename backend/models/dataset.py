import numpy as np
import pandas as pd
from typing import Tuple


TRUCK_MODELS = [
    {"model": "CAT 797F", "payload": 400, "speed_factor": 0.85},
    {"model": "CAT 793F", "payload": 250, "speed_factor": 0.90},
    {"model": "Komatsu 930E", "payload": 320, "speed_factor": 0.88},
    {"model": "Komatsu 860E", "payload": 240, "speed_factor": 0.92},
    {"model": "BelAZ 75710", "payload": 450, "speed_factor": 0.80},
    {"model": "Liebherr T 284", "payload": 363, "speed_factor": 0.86},
]

SHOVEL_MODELS = [
    {"model": "CAT 7495", "productivity": 8500, "reliability": 0.92},
    {"model": "P&H 4100XPC", "productivity": 9000, "reliability": 0.90},
    {"model": "Komatsu PC8000", "productivity": 7500, "reliability": 0.94},
    {"model": "Liebherr R 9800", "productivity": 8000, "reliability": 0.91},
    {"model": "Hitachi EX8000", "productivity": 7800, "reliability": 0.93},
]


def generate_dispatch_dataset(
    n_trucks: int = 30,
    n_shovels: int = 6,
    n_records: int = 12000,
    seed: int = 42,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    rng = np.random.RandomState(seed)

    trucks = []
    for i in range(1, n_trucks + 1):
        spec = rng.choice(TRUCK_MODELS)
        trucks.append({
            "truck_id": f"TRK-{i:03d}",
            "model": spec["model"],
            "payload_capacity": spec["payload"] + rng.randint(-20, 20),
            "speed_factor": round(spec["speed_factor"] + rng.uniform(-0.03, 0.03), 3),
        })
    trucks_df = pd.DataFrame(trucks)

    shovels = []
    for i in range(1, n_shovels + 1):
        spec = rng.choice(SHOVEL_MODELS)
        shovels.append({
            "shovel_id": f"SHV-{i:02d}",
            "model": spec["model"],
            "productivity": spec["productivity"] + rng.randint(-500, 500),
            "reliability": round(spec["reliability"] + rng.uniform(-0.03, 0.03), 3),
            "location_x": round(rng.uniform(0, 5000), 1),
            "location_y": round(rng.uniform(0, 5000), 1),
        })
    shovels_df = pd.DataFrame(shovels)

    records = []
    for rec_id in range(1, n_records + 1):
        truck = trucks_df.iloc[rng.randint(0, len(trucks_df))]
        shovel = shovels_df.iloc[rng.randint(0, len(shovels_df))]

        distance = round(rng.uniform(0.5, 8.0), 2)
        queue_length = max(0, int(rng.poisson(3)))
        traffic_index = round(np.clip(rng.normal(0.5, 0.2), 0.05, 1.0), 3)
        payload = truck["payload_capacity"]
        shovel_prod = shovel["productivity"]
        shift = rng.choice(["day", "night"])
        hour_of_day = rng.randint(0, 24)

        shovel_prod_norm = shovel_prod / 10000.0
        payload_norm = payload / 500.0

        log_hazard = (
            0.15 * queue_length
            + 0.05 * distance
            + 0.08 * traffic_index
            - 0.04 * shovel_prod_norm * 10
            + 0.03 * payload_norm
            + (0.05 if shift == "night" else 0.0)
        )

        base_rate = 0.15
        hazard = base_rate * np.exp(log_hazard)
        hazard = np.clip(hazard, 0.01, 5.0)

        scale = 1.0 / hazard
        time_to_service = rng.exponential(scale)
        time_to_service = np.clip(time_to_service, 0.5, 120.0)

        censoring_time = rng.uniform(5, 60)
        if rng.random() < 0.12:
            event_observed = 0
            observed_time = min(time_to_service, censoring_time)
        else:
            event_observed = 1
            observed_time = time_to_service

        loading_time = round(
            (payload / (shovel_prod / 60.0)) * (1 + 0.1 * rng.normal()) + rng.uniform(0.5, 2.0),
            2,
        )
        loading_time = max(1.0, loading_time)

        travel_time = round(
            (distance / (30 * truck["speed_factor"])) * 60 * (1 + 0.3 * traffic_index) + rng.normal(0, 1),
            2,
        )
        travel_time = max(1.0, travel_time)

        cycle_time = round(observed_time + loading_time + travel_time * 2, 2)

        records.append({
            "record_id": rec_id,
            "truck_id": truck["truck_id"],
            "shovel_id": shovel["shovel_id"],
            "distance_km": distance,
            "queue_length": queue_length,
            "payload_tons": payload,
            "traffic_index": traffic_index,
            "shovel_productivity": shovel_prod,
            "shift": shift,
            "hour_of_day": hour_of_day,
            "time_to_service": round(observed_time, 2),
            "event_observed": event_observed,
            "loading_time": loading_time,
            "travel_time": travel_time,
            "cycle_time": cycle_time,
        })

    records_df = pd.DataFrame(records)
    return records_df, trucks_df, shovels_df
