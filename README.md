# HookLab

**HookLab** is a full-stack webhook inspection, validation, and replay platform. External providers (such as Stripe or GitHub) send HTTP requests to public receiver URLs (`/hooks/:slug`). HookLab captures the exact raw payload without dropping invalid requests, verifies HMAC-SHA256 signatures and JSON validation rules, streams updates live over Socket.IO, persists events and lifecycle timelines in MongoDB, and replays deliveries asynchronously via BullMQ and Redis.

## Overview

Developers debugging webhook integrations often have to trigger real external events or sift through blind server logs. HookLab provides a single workspace to:

- Receive webhooks on unique, toggleable URLs (`/hooks/:slug`) for any HTTP method and content type.
- Inspect raw bodies, parsed JSON, headers, query parameters, source IPs, and response metadata.
- Verify cryptographic signatures and JSON payload schemas **without dropping** failed requests.
- Compare any two captured events side-by-side to spot header and payload differences.
- Replay single events or batch-replay failed deliveries safely with SSRF protection, idempotency keys, and exponential-backoff retries.

## Key Features

### Webhook Capture & Inspection
- Public ingestion route (`ALL /hooks/:slug`) supporting `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, and `OPTIONS`.
- Exact raw-body capture before JSON parsing, capped at `MAX_WEBHOOK_BODY_BYTES` (default 1 MB) with two-stage enforcement (`Content-Length` pre-check and streaming byte counter).
- Non-blocking **HMAC-SHA256 signature verification** with AES-256-GCM encrypted secrets at rest and constant-time comparison (`crypto.timingSafeEqual`).
- Non-blocking **JSON payload validation rules** (dot-path `required`, `type`, and `enum` checks, up to 50 rules per endpoint).
- Paginated event history with filters (`method`, `signatureStatus`, `validationStatus`, ISO `from`/`to`, and ReDoS-safe search on `rawBody`, `path`, or exact `_id`).
- Separate lifecycle timeline (`event_timelines`) tracking `received`, `signature_verified`, `signature_failed`, `validated`, `validation_failed`, `inspected` (recorded at most once), `replay_queued`, `delivery_attempted`, `delivery_succeeded`, and `delivery_failed`.
- Deterministic header and recursive JSON/array event comparison (`GET /api/v1/endpoints/:endpointId/events/compare`).

### Replay & Delivery Pipeline
- Asynchronous outbound replay backed by BullMQ (`webhook-delivery` queue) and a dedicated worker process (`backend/src/worker.js`).
- Single-event replay with optional `Idempotency-Key` header (unique DB index returns `409 Conflict` on duplicates).
- Batch replay of up to 25 unique failed events per endpoint using a MongoDB aggregation pipeline so repeated failures on one event do not starve the batch cap.
- Double SSRF protection at both enqueue time and worker execution time (blocks non-HTTP(S) URLs, embedded credentials, `localhost`, private/loopback/CGNAT/link-local/metadata IPv4 and IPv6 ranges, DNS resolution to blocked IPs, and HTTP redirects).
- Automatic retries (3 attempts, 5 s exponential backoff) for `5xx`, `408`, `429`, timeouts, and network errors; immediate terminal failure for other `4xx` responses, SSRF blocks, and deleted events.
- Async cleanup queue (`event-cleanup`) that deletes related events, deliveries, and timelines when an endpoint is removed.

### Realtime, Auth & Admin
- Real-time Socket.IO namespace (`/ws`) with HS256 JWT handshake auth, owner-checked rooms (`endpoint:<endpointId>`), and Redis Pub/Sub cross-process relay from worker to API server.
- Dual-token authentication: short-lived in-memory JWT access tokens (`HS256`) and opaque refresh tokens stored as SHA-256 hashes in MongoDB, delivered via `HttpOnly` cookies with token reuse detection.
- Admin operations API and UI for aggregate platform stats, MongoDB/Redis/BullMQ queue health, searchable paginated user management, and account suspension (with self-suspension guard and immediate refresh-token revocation).
- Redis read-through endpoint slug cache (`300s` TTL) and fixed-window rate limiters that both **fail soft** if Redis is unavailable.

## Technology Stack

| Layer | Technology | Role in HookLab |
|---|---|---|
| Runtime | Node.js `>=20.0.0` (Docker: `node:22-alpine`) | ES module backend API and worker processes |
| Backend API | Express 4, Helmet 8, CORS, cookie-parser | HTTP routing, security headers, CORS allowlist, cookie parsing |
| Validation & Config | Zod 3 | Request validation and fail-fast environment variable validation |
| Database | MongoDB 7 (Mongoose 8) | Primary persistence and TTL-based data retention |
| Cache, Limits & Queues | Redis 7 (ioredis 5), BullMQ 6 | Slug cache, fail-soft rate limiting, delivery/cleanup queues, Socket.IO Pub/Sub |
| Realtime | Socket.IO 4, `@socket.io/redis-adapter`, `@socket.io/redis-emitter` | Live `/ws` event and delivery streaming across API and worker processes |
| Auth & Crypto | `bcryptjs`, `jsonwebtoken`, Node `crypto` | Password hashing (12 rounds), HS256 JWTs, AES-256-GCM secret encryption, HMAC-SHA256 |
| Logging | Pino 9, `pino-http` | Structured request/app logging with sensitive field redaction |
| Frontend | React 18, Vite 6, `react-router-dom` 6, `lucide-react`, custom CSS | Single-page web workspace (`frontend/`) |
| Testing & Load | Vitest 2, Supertest 7, k6 | Unit/integration test suites and ingestion load testing |

## Architecture Overview

```mermaid
flowchart LR
    Provider["External Providers<br/>(Stripe, GitHub, curl)"] -->|"ALL /hooks/:slug"| API["API Server<br/>(Express + Socket.IO /ws)"]
    UI["Frontend SPA<br/>(React 18 + Vite)"] -->|"REST /api/v1<br/>+ Socket.IO /ws"| API
    API --> Mongo["MongoDB 7"]
    API --> Redis["Redis 7<br/>(Cache, Rate Limits, Queues, Pub/Sub)"]
    Redis --> Worker["BullMQ Worker<br/>(delivery + cleanup)"]
    Worker --> Mongo
    Worker -.->|"Redis Emitter -> /ws"| Redis
    Worker -->|"SSRF-checked HTTP"| Target["User Target URL"]
```

For internal designs, sequence diagrams, ER diagrams, and security details, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Project Structure

```text
HookLab/
├── backend/
│   ├── src/
│   │   ├── app.js                 # Express middleware chain & route mounting
│   │   ├── server.js              # HTTP server, Socket.IO + Redis adapter, shutdown
│   │   ├── worker.js              # BullMQ delivery & cleanup workers, shutdown
│   │   ├── config/                # Zod env config, Pino logger, Mongo & Redis clients
│   │   ├── lib/                   # crypto, errors, eventDiff, hmac, jwt, payloadValidator, slug, ssrfGuard
│   │   ├── middleware/            # auth, errorHandler, rateLimit, rawBody, requestId, validate
│   │   ├── queues/                # BullMQ queue definitions & stats helper
│   │   └── modules/
│   │       ├── admin/             # Platform stats, user list/suspend, internal health
│   │       ├── auth/              # Register, login, refresh (reuse detection), logout, me
│   │       ├── deliveries/        # Replay triggers, delivery queries, worker processors
│   │       ├── endpoints/         # Receiver CRUD, toggle, secret rotation, Redis slug cache
│   │       ├── events/            # Event history, inspection, compare/diff, timelines
│   │       ├── health/            # /health/live and /health/ready
│   │       ├── ingestion/         # Public ALL /hooks/:slug receiver
│   │       └── realtime/          # Socket.IO /ws server & worker Redis emitter
│   ├── tests/
│   │   ├── unit/                  # crypto, env, eventDiff, hmac, payloadValidator, rateLimit, ssrfGuard
│   │   └── integration/           # health, auth-endpoints, ingestion, replay, phase4, admin, real-mongo, real-redis-bullmq
│   ├── load-tests/                # k6 ingestion load test script & README
│   ├── Dockerfile                 # Multi-stage node:22-alpine production image
│   ├── docker-compose.yml         # mongo, redis, api, worker services
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── app.jsx                # Routes, Landing, Auth, NotFound, lazy pages
│   │   ├── main.jsx               # React root & providers
│   │   ├── lib/api.js             # Fetch wrapper, in-memory token, deduplicated refresh
│   │   ├── state/                 # auth.jsx, toast.jsx
│   │   ├── pages/                 # dashboard, endpoint, settings, admin
│   │   ├── components/            # shell, endpoint-form, ui, error-boundary, landing visuals
│   │   └── styles.css             # Custom stylesheet (no Tailwind)
│   ├── vite.config.js             # Dev proxy for /api, /health, /hooks, /socket.io
│   └── .env.example
├── ARCHITECTURE.md
└── README.md
```

## How It Works

1. **Create an endpoint:** Register/sign in, create a receiver endpoint, and copy the generated `/hooks/ep_...` URL and one-time signing secret (`whsec_...`). Optionally set a default replay `destinationUrl`, enable HMAC-SHA256 verification, and add JSON validation rules.
2. **Send webhooks:** Point a provider or `curl` at `${PUBLIC_BASE_URL}/hooks/:slug`. HookLab stores the raw body, checks signature and validation rules without dropping failures, updates the timeline, and emits `webhook:received` to `/ws`.
3. **Inspect & compare:** Open the endpoint page (`/endpoints/:id`) to filter events, inspect raw/parsed payloads, view timelines, and diff any two events side-by-side.
4. **Replay & monitor:** Replay a single event (with optional `Idempotency-Key` or target URL override) or batch-replay failed deliveries. The worker re-checks SSRF rules, forwards the original raw bytes with `x-hooklab-*` headers, retries transient failures, and streams `delivery:updated` back to the UI.

## API Overview

Base prefix for authenticated routes: `/api/v1`. Error responses follow `{ success: false, error: { code, message, details? }, requestId }`.

| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| `GET` | `/health/live` | Process liveness probe | Public |
| `GET` | `/health/ready` | MongoDB & Redis readiness probe | Public |
| `GET` | `/api/v1` | Basic API metadata | Public |
| `POST` | `/api/v1/auth/register` | Create user account and session | Public (Auth limit) |
| `POST` | `/api/v1/auth/login` | Sign in and issue session | Public (Auth limit) |
| `POST` | `/api/v1/auth/refresh` | Rotate refresh cookie and issue new JWT | Cookie (Auth limit) |
| `POST` | `/api/v1/auth/logout` | Revoke refresh token and clear cookie | Public |
| `GET` | `/api/v1/auth/me` | Return current user profile | JWT |
| `POST` | `/api/v1/endpoints` | Create endpoint (returns `secretOnce`) | JWT |
| `GET` | `/api/v1/endpoints` | List caller's endpoints | JWT |
| `GET` | `/api/v1/endpoints/:endpointId` | Get single owned endpoint | JWT |
| `PATCH` | `/api/v1/endpoints/:endpointId` | Update endpoint config & invalidate cache | JWT |
| `POST` | `/api/v1/endpoints/:endpointId/toggle` | Enable or pause endpoint | JWT |
| `POST` | `/api/v1/endpoints/:endpointId/rotate-secret` | Rotate signing secret (returns `secretOnce`) | JWT |
| `DELETE` | `/api/v1/endpoints/:endpointId` | Delete endpoint & enqueue cleanup job | JWT |
| `ALL` | `/hooks/:slug` | Public webhook ingestion endpoint | Public (Ingest limit) |
| `GET` | `/api/v1/endpoints/:endpointId/events` | Paginated, filtered event summaries | JWT |
| `GET` | `/api/v1/endpoints/:endpointId/events/compare` | Header & JSON body diff (`leftId`, `rightId`) | JWT |
| `GET` | `/api/v1/events/:eventId` | Full event detail (logs `inspected` once) | JWT |
| `GET` | `/api/v1/events/:eventId/timeline` | Chronological event lifecycle timeline | JWT |
| `POST` | `/api/v1/events/:eventId/replays` | Enqueue single replay (`202 Accepted`) | JWT (Replay limit) |
| `POST` | `/api/v1/endpoints/:endpointId/replays/failed` | Batch replay up to 25 unique failed events | JWT (Replay limit) |
| `GET` | `/api/v1/events/:eventId/deliveries` | List deliveries for one event | JWT |
| `GET` | `/api/v1/endpoints/:endpointId/deliveries` | Paginated deliveries for an endpoint | JWT |
| `GET` | `/api/v1/deliveries/:deliveryId` | Delivery detail with all attempts | JWT |
| `GET` | `/api/v1/admin/stats` | Platform aggregate counts | JWT + `admin` |
| `GET` | `/api/v1/admin/users` | Paginated/searchable user list | JWT + `admin` |
| `PATCH` | `/api/v1/admin/users/:userId/suspend` | Suspend/reactivate user (revokes tokens) | JWT + `admin` |
| `GET` | `/api/v1/admin/health` | MongoDB, Redis, and BullMQ queue counts | JWT + `admin` |

### Quick Ingestion Example

```bash
curl -X POST http://localhost:4000/hooks/ep_your_slug_here \
  -H "Content-Type: application/json" \
  -d '{"event":"payment.succeeded","data":{"object":{"id":"pi_123"}}}'
```

Expected response (`200 OK`):

```json
{
  "received": true,
  "eventId": "67f..."
}
```

## Data Model

MongoDB stores 6 collections (all event, timeline, and delivery documents auto-expire via TTL indexes on `expiresAt` based on the endpoint's `retentionDays`, 1–90 days):

- **`users`** — Accounts, `bcryptjs` password hashes, `role` (`user` | `admin`), suspension metadata.
- **`refresh_tokens`** — SHA-256 token hashes, rotation chain (`replacedByTokenHash`), TTL auto-expiry.
- **`endpoints`** — Receiver URLs (`slug`), `isEnabled`, `destinationUrl`, encrypted `signatureConfig`, `validationRules`, `retentionDays`, `eventCount`, `lastEventAt`.
- **`webhook_events`** — Immutable captured requests, raw/parsed bodies, signature & validation statuses/errors, `firstInspectedAt`.
- **`event_timelines`** — Chronological lifecycle entries linked by `eventId`.
- **`deliveries`** — Replay jobs, unique `(endpointId, idempotencyKey)`, status, and embedded `attempts` array (`responseBodySnippet` capped at 4096 bytes).

## Prerequisites and Setup

- **Node.js** `>=20.0.0` and `npm`
- **MongoDB 7** and **Redis 7** (or **Docker Desktop** with Compose)

```bash
# 1. Backend dependencies and env
cd backend
npm install
cp .env.example .env

# 2. Generate strong secrets for JWT_ACCESS_SECRET and SECRET_ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Frontend dependencies (optional env for separate hosting)
cd ../frontend
npm install
```

## Environment Variables

### Backend (`backend/.env`, validated in `backend/src/config/env.js`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `HOST` | No | `0.0.0.0` | HTTP bind host |
| `PORT` | No | `4000` | HTTP bind port (`1–65535`) |
| `LOG_LEVEL` | No | `info` | Pino log level (auto `silent` in `test`) |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated origin allowlist |
| `MONGO_URI` | **Yes** | — | MongoDB connection string |
| `REDIS_URL` | **Yes** | — | Redis connection string |
| `JWT_ACCESS_SECRET` | **Yes** | — | HS256 signing secret (min 32 chars) |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | No | `7` | Refresh token lifetime (`1–90` days) |
| `COOKIE_SAME_SITE` | No | `lax` | Refresh cookie `SameSite` (`lax`, `strict`, `none`) |
| `PUBLIC_BASE_URL` | No | `http://localhost:4000` | Base URL for generated `webhookUrl` |
| `SECRET_ENCRYPTION_KEY` | **Yes** | — | 64-char hex string (32 bytes) for AES-256-GCM |
| `STANDARD_BODY_LIMIT` | No | `100kb` | JSON limit for `/api/*` |
| `MAX_WEBHOOK_BODY_BYTES` | No | `1048576` | Raw body byte limit for `/hooks/:slug` |
| `SHUTDOWN_TIMEOUT_MS` | No | `15000` | Graceful shutdown deadline (ms) |
| `ALLOW_LOCAL_REPLAY_TARGETS` | No | `false` | Local dev opt-in to allow localhost/private replay targets |
| `WORKER_CONCURRENCY` | No | `5` | BullMQ delivery worker concurrency (`1–50`) |
| `DELIVERY_TIMEOUT_MS` | No | `10000` | Outbound replay timeout (`1000–60000` ms) |
| `RATE_LIMIT_AUTH_MAX` | No | `10` | Auth requests per 60 s per IP |
| `RATE_LIMIT_API_MAX` | No | `120` | Authenticated API requests per 60 s |
| `RATE_LIMIT_REPLAY_MAX` | No | `30` | Replay requests per 60 s |
| `RATE_LIMIT_INGEST_MAX` | No | `120` | Ingestion requests per 60 s per `slug:ip` |

### Frontend (`frontend/.env.local`, see `frontend/.env.example`)

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_API_BASE_URL` | No | `/api/v1` | API base URL (leave default to use Vite dev proxy) |
| `VITE_WS_URL` | No | Current origin + `/ws` | Optional separate Socket.IO origin or `/ws` URL |

## Running the Application

### Option A: Docker Compose (Backend + MongoDB + Redis)

```bash
cd backend
npm run docker:up       # builds image and starts mongo, redis, api, worker
npm run docker:down     # stops and removes containers
```

### Option B: Local Processes

```bash
# Terminal 1: API server (watch mode)
cd backend
npm run dev             # or: npm start

# Terminal 2: BullMQ worker (watch mode)
cd backend
npm run worker:dev      # or: npm run worker

# Terminal 3: Frontend dev server (http://localhost:5173)
cd frontend
npm run dev             # production build: npm run build
```

## Testing

```bash
cd backend
npm test                # vitest run (unit + integration)
npm run test:watch      # vitest watch mode
```

**Unit tests (`backend/tests/unit/`):** `crypto`, `env`, `eventDiff`, `hmac`, `payloadValidator`, `rateLimit`, `ssrfGuard`.

**Integration tests (`backend/tests/integration/`):** `health`, `auth-endpoints`, `ingestion`, `replay`, `phase4-differentiators`, `admin`, `real-mongo`, `real-redis-bullmq`.

### Load Testing (k6)

See [backend/load-tests/README.md](./backend/load-tests/README.md) for prerequisites and rate-limit tuning.

```bash
cd backend
npm run loadtest        # smoke profile (~20s, 5 VUs)
npm run loadtest:load   # load profile (~60s, 20 VUs)
```

## Deployment

`backend/Dockerfile` defines a multi-stage `node:22-alpine` production image that installs production dependencies only (`npm ci --omit=dev`), runs as the non-root `node` user, exposes port `4000`, and checks `/health/live`. The same image runs both:

- **API server:** default `CMD ["node", "src/server.js"]`
- **BullMQ worker:** override with `["node", "src/worker.js"]`

`backend/docker-compose.yml` wires `mongo:7`, `redis:7-alpine` (with AOF persistence), `api`, and `worker`. Note that no CI/CD workflow files are present in this repository, and the frontend has no Dockerfile (it builds to static files via `npm run build`).

## Security

- **Password & Token Security:** `bcryptjs` (12 rounds), pinned `HS256` JWTs with DB user check on every request, SHA-256 hashed refresh tokens in `HttpOnly` cookies with reuse detection.
- **Secret Storage:** Signing secrets are encrypted at rest with AES-256-GCM and exposed only once on creation or rotation.
- **SSRF Protection:** Double-checked at enqueue and execution time with DNS resolution checks, blocked IPv4/IPv6 ranges, disabled redirects, and `ALLOW_LOCAL_REPLAY_TARGETS=false` by default.
- **API Hardening:** Helmet headers, strict CORS allowlist, Zod `.strict()` schemas, `escapeRegex()` for ReDoS-safe search, fail-soft Redis rate limiting, and Pino redaction of auth headers, cookies, passwords, tokens, and secrets.
- **Timing-Safe Verification:** HMAC-SHA256 digests are compared with `crypto.timingSafeEqual`.

## Limitations & Potential Improvements

The following are genuine limitations observed in the current implementation:

- **Refresh token race condition:** In `backend/src/modules/auth/auth.controller.js`, `issueSession()` runs before atomically marking the old refresh token revoked; two concurrent refresh requests with the same cookie could both succeed.
- **No endpoint list pagination:** `GET /api/v1/endpoints` returns all endpoints owned by the user in a single query.
- **No profile editing or password change API:** The `/settings` page explicitly notes these controls are unavailable.
- **No worker heartbeat endpoint:** `/api/v1/admin/health` reports MongoDB, Redis, and BullMQ queue counts, not individual worker liveness.
- **Incomplete `.env.example`:** `backend/.env.example` omits `COOKIE_SAME_SITE`, `WORKER_CONCURRENCY`, `DELIVERY_TIMEOUT_MS`, and `RATE_LIMIT_*_MAX` even though `env.js` validates them.
- **No hardcoded frontend request timeout:** `frontend/src/lib/api.js` supports caller-supplied `AbortSignal`s but does not enforce a default timeout.
- **No license file or CI/CD workflows** are currently included in the repository.

*Note: Documentation updates describe the current codebase and do not modify or fix the items above.*
