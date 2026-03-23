from pydantic import BaseModel, Field
from typing import Dict, List, Optional


class PredictWaitRequest(BaseModel):
    distance_km: float = Field(..., ge=0.1, le=20.0)
    queue_length: int = Field(..., ge=0, le=30)
    payload_tons: float = Field(..., ge=50, le=600)
    traffic_index: float = Field(..., ge=0.0, le=1.0)
    shovel_productivity: float = Field(..., ge=3000, le=15000)
    shift: str = Field(default="day")


class RecommendShovelRequest(BaseModel):
    truck_id: str
    payload: float = Field(..., ge=50, le=600)
    traffic_index: float = Field(default=0.5, ge=0.0, le=1.0)
    shift: str = Field(default="day")
    current_x: float = Field(default=2500.0)
    current_y: float = Field(default=2500.0)
    queue_override: Optional[Dict[str, int]] = None


class SimulateRequest(BaseModel):
    n_trucks: Optional[int] = Field(default=None, ge=5, le=100)
    traffic_index: float = Field(default=0.5, ge=0.0, le=1.0)
    shift: str = Field(default="day")
    shovel_productivity_modifier: float = Field(default=1.0, ge=0.3, le=2.0)
    queue_modifier: float = Field(default=1.0, ge=0.5, le=3.0)
    disabled_shovels: Optional[List[str]] = None


class DispatchAllRequest(BaseModel):
    traffic_index: float = Field(default=0.5, ge=0.0, le=1.0)
    shift: str = Field(default="day")
    queue_override: Optional[Dict[str, int]] = None
