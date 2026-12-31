# Backend Load Testing (k6)

Targets `POST /hooks/:slug` webhook ingestion throughput and latency.

## Prerequisites
- [k6](https://k6.io/) installed (`k6 version`)
- HookLab backend running (either `npm start` or `docker compose up -d --build` inside `backend/`)

## Rate Limit Note
By default, `RATE_LIMIT_INGEST_MAX` is `120` requests per minute per `slug:ip` (see `src/config/env.js`).
When running sustained load tests against your own local/staging instance, raise it via environment variable:

```powershell
# PowerShell with Docker Compose
$env:RATE_LIMIT_INGEST_MAX = "10000"
docker compose up -d --build
```

## Run Profiles

```powershell
# Quick smoke test (5 VUs, ~20s) - auto-registers a test user & endpoint
k6 run load-tests/ingestion.js

# Standard load test (20 VUs, ~60s)
k6 run -e PROFILE=load load-tests/ingestion.js

# Stress test (ramps to 100 VUs, ~100s)
k6 run -e PROFILE=stress load-tests/ingestion.js
```

## Optional Environment Variables
| Variable | Default | Description |
| --- | --- | --- |
| `BASE_URL` | `http://127.0.0.1:4000` | Target backend base URL |
| `PROFILE` | `smoke` | `smoke`, `load`, or `stress` |
| `HOOK_SLUG` | *(auto-created)* | Reuse an existing endpoint slug instead of registering in `setup()` |
| `ENABLE_HMAC` | `false` | When `true`, creates an HMAC-enabled endpoint and signs every request |
| `WEBHOOK_SECRET` | `""` | Signing secret when reusing `HOOK_SLUG` with HMAC enabled |
| `SLEEP_MS` | `0` | Optional pause between requests per VU |

## Thresholds
- `http_req_failed`: `< 1%`
- `hooklab_ingest_accepted_rate`: `> 99%`
- `hooklab_ingest_duration_ms`: `p(95) < 500ms`, `p(99) < 1000ms`
