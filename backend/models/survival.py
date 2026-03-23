import numpy as np
import pandas as pd
from lifelines import CoxPHFitter, KaplanMeierFitter
from lifelines.utils import concordance_index
from typing import Dict, List, Optional
import warnings

warnings.filterwarnings("ignore")

FEATURE_COLS = [
    "distance_km", "queue_length", "payload_tons",
    "traffic_index", "shovel_productivity", "is_night_shift",
]


class WaitTimeSurvivalModel:
    def __init__(self):
        self.cox_model: Optional[CoxPHFitter] = None
        self.km_fitters: Dict[str, KaplanMeierFitter] = {}
        self.km_global: Optional[KaplanMeierFitter] = None
        self.c_index: float = 0.0
        self.feature_cols = FEATURE_COLS

    def _prepare(self, df: pd.DataFrame) -> pd.DataFrame:
        prep = df.copy()
        prep["is_night_shift"] = (prep["shift"] == "night").astype(int)
        return prep

    def fit(self, df: pd.DataFrame) -> Dict:
        prep = self._prepare(df)
        train_df = prep[self.feature_cols + ["time_to_service", "event_observed"]].dropna()

        self.cox_model = CoxPHFitter(penalizer=0.01)
        self.cox_model.fit(
            train_df,
            duration_col="time_to_service",
            event_col="event_observed",
        )

        self.km_global = KaplanMeierFitter()
        self.km_global.fit(
            durations=train_df["time_to_service"],
            event_observed=train_df["event_observed"],
        )

        for shovel_id in df["shovel_id"].unique():
            mask = prep["shovel_id"] == shovel_id
            sub = prep.loc[mask]
            km = KaplanMeierFitter()
            km.fit(
                durations=sub["time_to_service"],
                event_observed=sub["event_observed"],
                label=shovel_id,
            )
            self.km_fitters[shovel_id] = km

        predictions = self.cox_model.predict_partial_hazard(train_df[self.feature_cols])
        self.c_index = concordance_index(
            train_df["time_to_service"],
            -predictions.values.flatten(),
            train_df["event_observed"],
        )

        summary = self.cox_model.summary
        coefs = {}
        for feat in self.feature_cols:
            if feat in summary.index:
                coefs[feat] = {
                    "coef": round(float(summary.loc[feat, "coef"]), 4),
                    "exp_coef": round(float(summary.loc[feat, "exp(coef)"]), 4),
                    "p_value": round(float(summary.loc[feat, "p"]), 4),
                }

        return {
            "c_index": round(self.c_index, 4),
            "n_samples": len(train_df),
            "n_events": int(train_df["event_observed"].sum()),
            "coefficients": coefs,
        }

    def predict_wait_time(self, features: Dict, times: Optional[List[float]] = None) -> Dict:
        if self.cox_model is None:
            raise ValueError("Model not fitted")

        feature_df = pd.DataFrame([features])[self.feature_cols]

        if times is None:
            times = [float(t) for t in np.arange(0, 61, 0.5)]

        surv = self.cox_model.predict_survival_function(feature_df, times=times)
        surv_vals = surv.values.flatten().tolist()

        median_raw = self.cox_model.predict_median(feature_df)
        if hasattr(median_raw, "values"):
            median_wait = float(median_raw.values.flatten()[0])
        else:
            median_wait = float(median_raw)
        if np.isinf(median_wait) or np.isnan(median_wait):
            median_wait = float(max(times))

        mean_wait = float(np.trapz([1 - s for s in surv_vals], times))

        ph_raw = self.cox_model.predict_partial_hazard(feature_df)
        hazard_ratio = float(ph_raw.values.flatten()[0]) if hasattr(ph_raw, "values") else float(ph_raw)

        service_probs = {}
        for threshold in [5, 10, 15, 20, 30]:
            idx = min(int(threshold * 2), len(surv_vals) - 1)
            service_probs[f"within_{threshold}_min"] = round(1 - surv_vals[idx], 4)

        return {
            "times": [round(t, 1) for t in times],
            "survival_probabilities": [round(v, 4) for v in surv_vals],
            "median_wait_minutes": round(median_wait, 2),
            "expected_wait_minutes": round(mean_wait, 2),
            "hazard_ratio": round(hazard_ratio, 4),
            "service_probabilities": service_probs,
        }

    def get_km_curve(self, shovel_id: Optional[str] = None) -> Dict:
        km = self.km_fitters.get(shovel_id, self.km_global) if shovel_id else self.km_global
        if km is None:
            raise ValueError("No KM fitter available")
        timeline = km.survival_function_.index.tolist()
        survival = km.survival_function_.values.flatten().tolist()
        ci = km.confidence_interval_
        return {
            "times": [round(t, 2) for t in timeline],
            "survival": [round(s, 4) for s in survival],
            "ci_lower": [round(float(v), 4) for v in ci.iloc[:, 0]],
            "ci_upper": [round(float(v), 4) for v in ci.iloc[:, 1]],
        }

    def get_all_shovel_km_curves(self) -> Dict[str, Dict]:
        result = {}
        for sid, km in self.km_fitters.items():
            timeline = km.survival_function_.index.tolist()
            survival = km.survival_function_.values.flatten().tolist()
            result[sid] = {
                "times": [round(t, 2) for t in timeline],
                "survival": [round(s, 4) for s in survival],
            }
        return result

    def build_features(self, distance: float, queue_length: int, payload: float,
                       traffic_index: float, shovel_productivity: float, shift: str) -> Dict:
        return {
            "distance_km": distance,
            "queue_length": queue_length,
            "payload_tons": payload,
            "traffic_index": traffic_index,
            "shovel_productivity": shovel_productivity,
            "is_night_shift": 1 if shift == "night" else 0,
        }
