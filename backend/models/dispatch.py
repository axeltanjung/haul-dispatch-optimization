import numpy as np
import pandas as pd
from typing import Dict, List, Optional
from models.survival import WaitTimeSurvivalModel


class DispatchEngine:
    def __init__(self, model: WaitTimeSurvivalModel, shovels_df: pd.DataFrame, dataset: pd.DataFrame):
        self.model = model
        self.shovels_df = shovels_df
        self.dataset = dataset
        self._queue_state: Dict[str, int] = {}
        self._refresh_queue_state()

    def _refresh_queue_state(self):
        latest = self.dataset.groupby("shovel_id")["queue_length"].last()
        self._queue_state = latest.to_dict()

    def set_queue_state(self, state: Dict[str, int]):
        self._queue_state = state

    def recommend_shovel(
        self,
        truck_id: str,
        payload: float,
        traffic_index: float,
        shift: str,
        current_x: float = 2500.0,
        current_y: float = 2500.0,
        queue_override: Optional[Dict[str, int]] = None,
    ) -> Dict:
        queue_state = queue_override or self._queue_state
        candidates = []

        for _, shovel in self.shovels_df.iterrows():
            sid = shovel["shovel_id"]
            dx = shovel["location_x"] - current_x
            dy = shovel["location_y"] - current_y
            distance = np.sqrt(dx**2 + dy**2) / 1000.0

            queue = queue_state.get(sid, 2)

            features = self.model.build_features(
                distance=distance,
                queue_length=queue,
                payload=payload,
                traffic_index=traffic_index,
                shovel_productivity=shovel["productivity"],
                shift=shift,
            )

            prediction = self.model.predict_wait_time(features)

            idle_cost_per_min = 12.0
            production_value_per_ton = 0.8
            travel_time = (distance / 30.0) * 60.0 * (1 + 0.3 * traffic_index)
            total_delay = prediction["expected_wait_minutes"] + travel_time
            cost = total_delay * idle_cost_per_min
            value = payload * production_value_per_ton
            score = value - cost

            risk = "low"
            if prediction["expected_wait_minutes"] > 20:
                risk = "high"
            elif prediction["expected_wait_minutes"] > 10:
                risk = "medium"

            candidates.append({
                "shovel_id": sid,
                "shovel_model": shovel["model"],
                "distance_km": round(distance, 2),
                "queue_length": queue,
                "shovel_productivity": int(shovel["productivity"]),
                "expected_wait_min": prediction["expected_wait_minutes"],
                "median_wait_min": prediction["median_wait_minutes"],
                "travel_time_min": round(travel_time, 2),
                "total_delay_min": round(total_delay, 2),
                "prob_served_10min": prediction["service_probabilities"].get("within_10_min", 0),
                "prob_served_15min": prediction["service_probabilities"].get("within_15_min", 0),
                "cost_score": round(cost, 2),
                "net_value_score": round(score, 2),
                "risk_level": risk,
                "survival_curve": {
                    "times": prediction["times"],
                    "probabilities": prediction["survival_probabilities"],
                },
            })

        candidates.sort(key=lambda c: c["total_delay_min"])
        best = candidates[0]["shovel_id"] if candidates else None

        return {
            "truck_id": truck_id,
            "recommended_shovel": best,
            "candidates": candidates,
        }

    def dispatch_all_trucks(
        self,
        trucks_df: pd.DataFrame,
        traffic_index: float = 0.5,
        shift: str = "day",
        queue_override: Optional[Dict[str, int]] = None,
    ) -> Dict:
        assignments = []
        total_idle = 0.0
        total_cycles = 0

        for _, truck in trucks_df.iterrows():
            rec = self.recommend_shovel(
                truck_id=truck["truck_id"],
                payload=truck["payload_capacity"],
                traffic_index=traffic_index,
                shift=shift,
                queue_override=queue_override,
            )

            best_candidate = next(
                (c for c in rec["candidates"] if c["shovel_id"] == rec["recommended_shovel"]),
                rec["candidates"][0] if rec["candidates"] else None,
            )

            if best_candidate:
                total_idle += best_candidate["expected_wait_min"]
                cycle_est = best_candidate["total_delay_min"] + best_candidate.get("travel_time_min", 5) + 5
                if cycle_est > 0:
                    total_cycles += 60.0 / cycle_est

            assignments.append({
                "truck_id": truck["truck_id"],
                "truck_model": truck["model"],
                "payload": int(truck["payload_capacity"]),
                "recommended_shovel": rec["recommended_shovel"],
                "expected_wait": best_candidate["expected_wait_min"] if best_candidate else 0,
                "total_delay": best_candidate["total_delay_min"] if best_candidate else 0,
                "prob_served_10min": best_candidate["prob_served_10min"] if best_candidate else 0,
                "risk_level": best_candidate["risk_level"] if best_candidate else "unknown",
                "alternatives": [
                    {
                        "shovel_id": c["shovel_id"],
                        "expected_wait": c["expected_wait_min"],
                        "total_delay": c["total_delay_min"],
                    }
                    for c in rec["candidates"][1:3]
                ],
            })

        shovel_loads = {}
        for a in assignments:
            sid = a["recommended_shovel"]
            shovel_loads[sid] = shovel_loads.get(sid, 0) + 1

        bottleneck = max(shovel_loads, key=shovel_loads.get) if shovel_loads else None

        n_trucks = len(assignments)
        avg_wait = total_idle / max(n_trucks, 1)

        return {
            "assignments": assignments,
            "summary": {
                "total_trucks": n_trucks,
                "avg_wait_time": round(avg_wait, 2),
                "total_idle_time": round(total_idle, 2),
                "throughput_cycles_per_hour": round(total_cycles, 1),
                "bottleneck_shovel": bottleneck,
                "shovel_utilization": {
                    sid: {"assigned_trucks": count, "utilization_pct": round(count / max(n_trucks, 1) * 100, 1)}
                    for sid, count in shovel_loads.items()
                },
            },
        }
