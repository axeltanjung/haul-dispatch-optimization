# Haul Truck Dispatch — Survival-Based Decision System

A full-stack dispatch optimization platform for open-pit mining operations. Uses **survival analysis** (Cox Proportional Hazards + Kaplan-Meier) to predict shovel queue waiting times and recommend optimal truck-to-shovel assignments that minimize fleet idle time and maximize throughput.

## Why Survival Analysis?

Traditional dispatch systems use average queue time or simple regression. This system models **"probability that a truck is still waiting after X minutes"** — a fundamentally richer representation that handles:

- **Right-censored data** — trucks still waiting when observed (12% of records)
- **Non-linear hazard relationships** — queue length, distance, and congestion compound multiplicatively
- **Per-shovel survival curves** — each shovel has a distinct waiting time distribution
- **Probabilistic thresholds** — "85% chance of being served within 10 minutes" is far more actionable than "average wait: 7 min"

## Architecture

```
┌─────────────────────┐      ┌──────────────────────────────────────┐
│   React + Tailwind  │ ───► │  FastAPI Backend                     │
│   Dark industrial   │ /api │                                      │
│   dashboard UI      │      │  ┌──────────────┐ ┌───────────────┐  │
│                     │      │  │ Cox PH Model  │ │ Kaplan-Meier  │  │
│  - Dashboard        │      │  │ (lifelines)   │ │ per shovel    │  │
│  - Dispatch Panel   │      │  └──────┬───────┘ └───────┬───────┘  │
│  - Shovel Analytics │      │         │                  │          │
│  - Simulation       │      │  ┌──────▼──────────────────▼───────┐  │
└─────────────────────┘      │  │        Dispatch Engine           │  │
                             │  │  - Evaluate all shovels/truck    │  │
                             │  │  - Cost function optimization    │  │
                             │  │  - Risk classification           │  │
                             │  └──────────────┬──────────────────┘  │
                             │  ┌──────────────▼──────────────────┐  │
                             │  │       Simulation Engine          │  │
                             │  │  - Fleet size what-if            │  │
                             │  │  - Productivity scenarios        │  │
                             │  │  - Congestion modeling           │  │
                             │  └─────────────────────────────────┘  │
                             └──────────────────────────────────────┘
```

## Project Structure

```
haul-truck-dispatch/
├── backend/
│   ├── main.py                    # FastAPI application + lifespan startup
│   ├── models/
│   │   ├── dataset.py             # Synthetic data generator (12K records)
│   │   ├── survival.py            # Cox PH + Kaplan-Meier models
│   │   ├── dispatch.py            # Decision engine (truck → shovel)
│   │   ├── simulation.py          # What-if simulation engine
│   │   └── schemas.py             # Pydantic request/response models
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.jsx                # Main layout + sidebar navigation
│   │   ├── api/client.js          # Axios API client
│   │   └── components/
│   │       ├── Dashboard.jsx      # KPIs, charts, model coefficients
│   │       ├── DispatchPanel.jsx   # Truck assignment table + risk badges
│   │       ├── ShovelAnalytics.jsx # Survival curves, queue & utilization
│   │       └── SimulationPanel.jsx # Interactive parameter sliders
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vite.config.js
│   ├── nginx.conf
│   └── Dockerfile
└── docker-compose.yml
```

## Data Generation

Generates **12,000 records** across 30 trucks and 6 shovels using an explicit hazard function:

```
hazard = 0.15 * exp(
    0.15 * queue_length
  + 0.05 * distance_km
  + 0.08 * traffic_index
  - 0.04 * shovel_productivity_normalized
  + 0.03 * payload_normalized
  + 0.05 * is_night_shift
)
```

Waiting times are drawn from `Exponential(1/hazard)`, with 12% of observations right-censored (truck still waiting). This produces data where:

- Higher queue → longer wait (strong effect)
- Higher shovel productivity → shorter wait
- More congestion → longer wait
- Night shift → slightly longer wait

### Equipment Fleet

| Truck Models | Payload (t) | Shovel Models | Productivity (t/hr) |
|---|---|---|---|
| CAT 797F | 400 | CAT 7495 | 8,500 |
| CAT 793F | 250 | P&H 4100XPC | 9,000 |
| Komatsu 930E | 320 | Komatsu PC8000 | 7,500 |
| Komatsu 860E | 240 | Liebherr R 9800 | 8,000 |
| BelAZ 75710 | 450 | Hitachi EX8000 | 7,800 |
| Liebherr T 284 | 363 | | |

## Core Models

### Cox Proportional Hazards

Trained on 6 features to predict individual survival curves:

| Feature | Effect |
|---|---|
| `queue_length` | +coef → longer wait |
| `distance_km` | +coef → longer wait |
| `traffic_index` | +coef → longer wait |
| `shovel_productivity` | −coef → shorter wait |
| `payload_tons` | +coef → slightly longer wait |
| `is_night_shift` | +coef → slightly longer wait |

Model quality measured by **concordance index (C-index)**.

### Kaplan-Meier Estimators

Fitted per-shovel to provide non-parametric survival curves with confidence intervals. Enables visual comparison of waiting time distributions across shovels.

## Dispatch Decision Engine

For each truck, the engine:

1. Computes Euclidean distance to every available shovel
2. Predicts waiting time survival curve for each truck-shovel pair via Cox PH
3. Calculates total delay = `expected_wait + travel_time`
4. Applies a cost function: `cost = total_delay × $12/min idle cost`
5. Computes net value: `payload × $0.80/ton − cost`
6. Ranks candidates by minimum total delay
7. Classifies risk: **green** (<10 min), **amber** (10–20 min), **red** (>20 min)

The recommendation is **model-driven**, not hardcoded — it changes with queue state, traffic, and shift.

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/dashboard` | KPIs, shovel stats, dispatch summary |
| `GET` | `/api/trucks` | List all trucks |
| `GET` | `/api/shovels` | List shovels with utilization stats |
| `POST` | `/api/predict_wait_time` | Predict wait time for given features |
| `POST` | `/api/recommend_shovel` | Recommend best shovel for a truck |
| `POST` | `/api/dispatch_all` | Dispatch all trucks simultaneously |
| `POST` | `/api/simulate` | Run what-if simulation |
| `GET` | `/api/km_curve?shovel_id=` | Kaplan-Meier curve (global or per-shovel) |
| `GET` | `/api/shovel_km_curves` | All per-shovel KM curves |
| `GET` | `/api/model_info` | Model coefficients and C-index |

### Example: Predict Wait Time

```bash
curl -X POST http://localhost:8000/api/predict_wait_time \
  -H "Content-Type: application/json" \
  -d '{
    "distance_km": 3.5,
    "queue_length": 4,
    "payload_tons": 320,
    "traffic_index": 0.6,
    "shovel_productivity": 8500,
    "shift": "day"
  }'
```

Response includes survival curve, median wait, expected wait, hazard ratio, and service probabilities (P served within 5/10/15/20/30 min).

### Example: Simulate

```bash
curl -X POST http://localhost:8000/api/simulate \
  -H "Content-Type: application/json" \
  -d '{
    "n_trucks": 50,
    "traffic_index": 0.8,
    "shovel_productivity_modifier": 0.7,
    "queue_modifier": 1.5
  }'
```

Returns simulated vs baseline comparison with impact metrics.

## Frontend Views

### Dashboard
- **KPI cards**: avg wait time, throughput (cycles/hr), fleet size, bottleneck shovel
- **Charts**: wait time by shovel (bar), truck assignment distribution (pie), queue lengths
- **Model coefficients** with hazard ratio display

### Dispatch Panel
- **Full assignment table**: truck → recommended shovel, expected wait, total delay, P(served < threshold), risk badge
- **Controls**: traffic slider, shift selector, configurable threshold
- **Color-coded risk**: green/amber/red badges; rows highlighted when above threshold
- **Alternative shovels** shown per truck

### Shovel Analytics
- **Overlaid survival curves**: all shovels on one chart (P still waiting vs. minutes)
- **Queue distribution** and **utilization rate** bar charts
- **Shovel detail cards**: productivity, reliability, avg wait, total loads

### Simulation Panel
- **Parameter sliders**: number of trucks (5–80), traffic congestion, shovel productivity (30%–200%), queue multiplier
- **Baseline vs simulated** comparison bar chart
- **Impact cards**: avg wait change, throughput change, idle time change
- **Shovel assignment redistribution** chart

## Quick Start

### Docker (recommended)

```bash
cd haul-truck-dispatch
docker-compose up --build
```

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API docs**: http://localhost:8000/docs

### Local Development

**Backend:**

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Frontend:**

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on port 3000 with Vite proxy forwarding `/api` requests to the backend.

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python 3.11, FastAPI, uvicorn |
| Survival modeling | lifelines (Cox PH, Kaplan-Meier) |
| Data processing | pandas, numpy, scipy |
| Validation | Pydantic v2 |
| Frontend | React 18, Vite 5 |
| Styling | Tailwind CSS 3 (dark industrial theme) |
| Charts | Recharts |
| Icons | Lucide React |
| HTTP client | Axios |
| Deployment | Docker, docker-compose, nginx |

## Cloud Deployment

The Docker setup is ready for deployment on any container platform:

- **Render**: connect repo, set `docker-compose.yml` as build config
- **AWS ECS**: push images to ECR, create task definitions for backend + frontend
- **GCP Cloud Run**: deploy each service independently, set backend URL as env var
- **Railway / Fly.io**: direct `docker-compose` support

## Future Enhancements

- **Real-time queue feed**: replace synthetic data with live telemetry
- **Reinforcement learning layer**: dynamic re-dispatch as queue state changes
- **Multi-objective optimization**: balance idle cost, fuel consumption, tire wear
- **Shift scheduling integration**: coordinate dispatch with crew rotations
- **GPS integration**: use real truck positions instead of assumed coordinates
