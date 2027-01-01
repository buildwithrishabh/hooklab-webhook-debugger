# HookLab Architecture

This document describes the internal design, module responsibilities, data models, security controls, runtime workflows, and known technical debt of **HookLab**, verified against the repository source code.

For setup, commands, and API usage overview, see [README.md](./README.md).

---

## 1. Architecture Overview

HookLab is structured as a **multi-process modular monolith** with a decoupled background worker and a separate single-page React frontend:

- **API Server (`backend/src/server.js`)** — Serves REST APIs (`/api/v1/*`), public webhook ingestion (`/hooks/:slug`), health probes (`/health/*`), and the authenticated Socket.IO namespace (`/ws`).
- **Background Worker (`backend/src/worker.js`)** — Runs two BullMQ workers (`webhook-delivery` and `event-cleanup`) in a separate Node.js process and publishes delivery updates back to the API server over Redis Pub/Sub.
- **MongoDB (`mongo:7`)** — Stores all persistent domain data and manages automatic retention via TTL indexes.
- **Redis (`redis:7-alpine`)** — Serves four distinct roles: endpoint slug cache, fixed-window rate-limit counters, BullMQ job queues, and Socket.IO cross-process Pub/Sub.
- **Frontend SPA (`frontend/`)** — React 18 / Vite 6 client communicating over REST (`/api/v1`) and WebSockets (`/ws`).

---

## 2. Technology Choices

| Technology | Role | Evidence / Notes |
|---|---|---|
| Express 4 | HTTP routing & middleware pipeline | Allows mounting raw-body capture (`/hooks`) ahead of `express.json()` (`/api`). |
| Mongoose 8 / MongoDB 7 | Document persistence & TTL expiry | Flexible storage for dynamic webhook headers/JSON payloads; TTL indexes handle retention cleanup automatically. |
| BullMQ 6 / Redis 7 | Async delivery & cleanup queues | Supports job IDs, exponential backoff, `UnrecoverableError`, and separate worker concurrency. |
| Socket.IO 4 + Redis Adapter/Emitter | Cross-process realtime streaming | Allows `worker.js` to broadcast `delivery:updated` without hosting a WebSocket server. |
| Zod 3 | Runtime schema & env validation | Validates both incoming HTTP payloads (`params`/`query`/`body`) and startup environment config. |
| Pino 9 | Structured JSON logging | Built-in `redact` paths prevent accidental logging of tokens, cookies, passwords, and signing secrets. |
| React 18 + Vite 6 + custom CSS | Frontend SPA | No Tailwind or external state library; uses React Context (`AuthProvider`, `ToastProvider`) and module-scoped access token storage. |

---

## 3. High-Level Design (HLD)

```mermaid
flowchart TB
    Ext["External Webhook Providers<br/>(Stripe, GitHub, curl)"]
    Browser["Browser Client<br/>(React 18 SPA)"]

    subgraph Backend["HookLab Backend"]
        API["API Server (src/server.js)<br/>Express 4 + Socket.IO /ws"]
        Worker["Worker Process (src/worker.js)<br/>BullMQ Workers + Redis Emitter"]
    end

    subgraph Data["Data & Messaging"]
        Mongo[("MongoDB 7<br/>6 Collections + TTL Indexes")]
        Redis[("Redis 7<br/>Cache · Rate Limits · BullMQ · Pub/Sub")]
    end

    Target["User Replay Target URL<br/>(Public HTTP/HTTPS)"]

    Ext -->|"ALL /hooks/:slug<br/>(raw bytes)"| API
    Browser -->|"HTTPS/HTTP /api/v1<br/>(Bearer JWT + HttpOnly Cookie)"| API
    Browser <-->|"WebSocket /ws<br/>(endpoint:join, live events)"| API

    API <--> Mongo
    API <--> Redis
    Worker <--> Mongo
    Worker <--> Redis
    Worker -->|"SSRF-checked fetch<br/>(redirect: error)"| Target
```

---

## 4. Low-Level Design (LLD)

### 4.1 Backend Module Map

| Area | Key Files | Responsibilities |
|---|---|---|
| Entrypoints | `src/app.js`, `src/server.js`, `src/worker.js` | Express assembly, HTTP + Socket.IO lifecycle, BullMQ worker startup, signal-based graceful shutdown |
| Config | `src/config/env.js`, `logger.js`, `mongo.js`, `redis.js` | Cached Zod env parsing, Pino logger with redaction, Mongoose & ioredis lifecycle/ping helpers |
| Shared Libs | `src/lib/crypto.js`, `jwt.js`, `slug.js`, `errors.js` | AES-256-GCM encrypt/decrypt, SHA-256 hashing, HS256 JWT sign/verify, `ep_<12-hex>` slug generator, `AppError` |
| Tooling Libs | `src/lib/hmac.js`, `payloadValidator.js`, `eventDiff.js`, `ssrfGuard.js` | Raw-body HMAC verification, dot-path JSON rule evaluator, deterministic recursive diff, IP/DNS SSRF guard |
| Middleware | `src/middleware/requestId.js`, `auth.js`, `rateLimit.js`, `validate.js`, `rawBody.js`, `errorHandler.js` | Correlation IDs, JWT + DB user check, RBAC, fail-soft Redis limiter, Zod validator, streaming raw body reader, centralized errors |
| Queues | `src/queues/queues.js` | Lazy BullMQ `Queue` creation (`webhook-delivery`, `event-cleanup`), job enqueueing, `getQueueStats()` |
| Auth Module | `src/modules/auth/*` | `User` & `RefreshToken` models, registration, login, refresh rotation + reuse detection, logout, `/me` |
| Endpoints Module | `src/modules/endpoints/*` | `Endpoint` model, CRUD, toggle, secret rotation, `endpointCache` (Redis read-through), cleanup job trigger |
| Ingestion Module | `src/modules/ingestion/*` | Public `ALL /hooks/:slug` handler coordinating cache lookup, raw body, HMAC, validation, persistence, timeline, and Socket.IO emit |
| Events Module | `src/modules/events/*` | `WebhookEvent` & `EventTimeline` models, paginated filtered list, atomic `firstInspectedAt`, compare/diff endpoint |
| Deliveries Module | `src/modules/deliveries/*` | `Delivery` model, single & batch replay controllers, `processDeliveryJob`, `processCleanupJob` |
| Realtime Module | `src/modules/realtime/socket.js`, `workerEmitter.js` | `/ws` namespace auth & owner-checked rooms, Redis adapter attachment, worker-side Redis emitter |
| Admin Module | `src/modules/admin/*` | Aggregate platform stats, searchable user pagination, suspension + token revocation, internal health + queue stats |
| Health Module | `src/modules/health/health.routes.js` | Public `/health/live` and `/health/ready` probes |

### 4.2 Frontend Module Map

- **`src/app.jsx` & `src/main.jsx`**: Sets up `BrowserRouter`, `ErrorBoundary`, `AuthProvider`, `ToastProvider`, lazy-loaded protected routes (`/dashboard`, `/endpoints/:id`, `/settings`, admin-only `/admin`), and public pages (`/`, `/login`, `/register`, `*`).
- **`src/lib/api.js`**: Central `fetch` wrapper keeping `accessToken` in module scope (never `localStorage`), setting `credentials: 'include'`, and deduplicating concurrent `401` token refreshes via a shared `refreshing` promise.
- **`src/state/auth.jsx` & `src/state/toast.jsx`**: React contexts for session lifecycle (calls `api.refresh()` on mount) and auto-dismissing notifications (4.2 s).
- **`src/pages/endpoint.jsx`**: Manages REST fetches (with `AbortController`), Socket.IO `/ws` connection (`io()`), event inspection panel, timeline tab, side-by-side compare modal, replay and batch-replay modals, deliveries tab, and endpoint configuration/rotation/deletion modals.
- **`src/pages/dashboard.jsx`, `settings.jsx`, `admin.jsx`**: Endpoint list/filtering/creation, read-only profile & sign-out, and admin stats/health/user management.
- **`src/components/endpoint-form.jsx`, `shell.jsx`, `ui.jsx`**: Endpoint configuration modal (with dynamic validation rule builder), responsive sidebar layout with 30 s `/health/ready` polling, and reusable accessible UI primitives.

---

## 5. Request Lifecycle

The Express middleware order in `backend/src/app.js` enforces strict separation between public raw-body ingestion and JSON API routes:

1. `app.disable('x-powered-by')` and `app.set('trust proxy', 1)`
2. `requestIdMiddleware` — validates `X-Request-Id` (`^[a-zA-Z0-9_-]{8,64}$`) or generates `req_<uuid>`, sets `req.id` and echoes `X-Request-Id`.
3. `pinoHttp` — attaches structured logger bound to `req.id` (skips `/health/live`; logs `>=500` as `error`, `>=400` as `warn`).
4. `helmet()` and `cors()` (checks `env.CORS_ORIGIN` allowlist; allows requests with no `Origin` header).
5. **Public ingestion branch (`/hooks`):** Mounted *before* `express.json()` so `rawBodyCapture` reads verbatim bytes before any parser runs.
6. **API branch (`/api`):** `express.json({ limit: env.STANDARD_BODY_LIMIT })` followed by `cookieParser()`.
7. **Routers:** `/health`, `/api/v1`, `/api/v1/auth` (per-route auth limiter), and `apiRateLimit`-protected `/api/v1/endpoints`, `/api/v1/events`, `/api/v1/deliveries`, `/api/v1/admin`.
8. **Fallback & Errors:** `notFoundHandler` → `errorHandler` returning `{ success: false, error: { code, message, details? }, requestId }`.

---

## 6. Core Workflows

### 6.1 Webhook Ingestion Flow

```mermaid
sequenceDiagram
    participant P as External Provider
    participant A as API (/hooks/:slug)
    participant R as Redis
    participant M as MongoDB
    participant WS as Socket.IO (/ws)

    P->>A: POST /hooks/:slug (raw bytes)
    A->>R: INCR ratelimit:ingest:<slug>:<ip> (fail-soft)
    A->>A: rawBodyCapture (Content-Length + stream <= 1MB)
    A->>R: GET endpoint:slug:<slug>
    alt Cache Miss or Redis Error
        A->>M: Endpoint.findOne({ slug })
        A->>R: SET endpoint:slug:<slug> EX 300
    end
    A->>A: If !isEnabled -> 410 Gone
    A->>A: Parse JSON if content-type is JSON
    A->>A: verifyWebhookSignature() (HMAC-SHA256, timingSafeEqual)
    A->>A: validateWebhookPayload() (dot-path rules)
    A->>M: Insert WebhookEvent
    par Parallel Updates
        A->>M: Increment Endpoint.eventCount & set lastEventAt
        A->>M: Insert EventTimeline entries
    end
    A->>WS: Emit webhook:received to endpoint:<id>
    A-->>P: 200 OK { received: true, eventId }
```

- **Success:** Persists immutable event + timeline entries, emits lightweight summary (`id`, `endpointId`, `method`, `path`, `contentType`, `signatureStatus`, `validationStatus`, `receivedAt`, `bodySizeBytes`), returns `200`.
- **Failure / Invalid payload:** Bad HMAC signatures and invalid JSON schemas are **never dropped**; they are stored with statuses (`missing`, `invalid`) and timeline entries (`signature_failed`, `validation_failed`). Only missing endpoints (`404`), disabled endpoints (`410`), or oversized payloads (`413`) are rejected.

### 6.2 Asynchronous Replay Flow

```mermaid
sequenceDiagram
    participant U as User / SPA
    participant A as API Server
    participant M as MongoDB
    participant Q as Redis / BullMQ
    participant W as Worker Process
    participant T as Target URL

    U->>A: POST /api/v1/events/:eventId/replays
    A->>M: Verify event & endpoint ownership
    A->>A: validateReplayUrl() (enqueue-time SSRF check)
    A->>M: Delivery.create (unique endpointId + idempotencyKey)
    A->>Q: enqueueDelivery (jobId: delivery-<id>, 3 attempts)
    alt Enqueue Throws
        A->>M: Delivery.findByIdAndDelete (rollback)
        A-->>U: Error response
    else Enqueued
        A->>M: Update bullJobId & insert replay_queued timeline
        A-->>U: 202 Accepted { deliveryId, status: "queued" }
    end

    Q->>W: Deliver job (deliver-event)
    W->>M: Load Delivery & WebhookEvent, set in_progress
    W->>W: Re-run validateReplayUrl() (DNS rebinding guard)
    W->>T: fetch(targetUrl, redirect: "error", AbortController)
    alt 2xx
        W->>M: Record attempt, status=succeeded, timeline=delivery_succeeded
    else 5xx / 408 / 429 / timeout / network
        W->>M: Record attempt, status=queued (or failed on final attempt)
        W->>Q: Throw Error (exponential backoff 5s)
    else 4xx (other) / SSRF block / missing event
        W->>M: Record attempt, status=failed
        W->>Q: Throw UnrecoverableError (stop retries)
    end
    W->>Q: Redis Emitter -> delivery:updated to /ws room
    Q-->>A: Adapter fan-out
    A-->>U: Socket.IO delivery:updated
```

### 6.3 Batch Replay & Endpoint Cleanup

- **Batch Replay (`POST /api/v1/endpoints/:endpointId/replays/failed`):** Aggregates unique failed `eventId`s sorted by `latestFailedAt` (capped at `limit <= 25`) so one repeatedly failing event cannot crowd out other failed events. Creates a `Delivery` with key `batch-replay-<eventId>-<timestamp>-<8-hex>`, rolls back on enqueue failure, logs `replay_queued` with `metadata.batch: true`, and returns `202 Accepted`.
- **Endpoint Deletion Cleanup:** `DELETE /api/v1/endpoints/:endpointId` deletes the `Endpoint`, invalidates `endpoint:slug:<slug>`, and enqueues `cleanup-endpoint-data` (`event-cleanup` queue). `processCleanupJob` runs `deleteMany` in parallel on `EventTimeline`, `Delivery`, and `WebhookEvent`. If enqueueing fails, the API still returns `200` and relies on MongoDB TTL indexes for eventual cleanup.

---

## 7. Database Architecture

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : has
    USERS ||--o{ ENDPOINTS : owns
    USERS ||--o{ WEBHOOK_EVENTS : owns
    USERS ||--o{ DELIVERIES : owns
    ENDPOINTS ||--o{ WEBHOOK_EVENTS : receives
    ENDPOINTS ||--o{ DELIVERIES : targets
    WEBHOOK_EVENTS ||--o{ EVENT_TIMELINES : logs
    WEBHOOK_EVENTS ||--o{ DELIVERIES : replayed_by
```

| Collection | Key Indexes | Retention / Constraints |
|---|---|---|
| `users` | `{ email: 1 }` (unique), `{ role: 1, isSuspended: 1 }` | Persistent |
| `refresh_tokens` | `{ tokenHash: 1 }` (unique), `{ userId: 1, revokedAt: 1 }`, `{ expiresAt: 1 }` (TTL `0`) | Auto-deleted at `expiresAt` |
| `endpoints` | `{ slug: 1 }` (unique), `{ ownerId: 1, createdAt: -1 }` | Persistent |
| `webhook_events` | `{ endpointId: 1, receivedAt: -1 }`, `{ endpointId: 1, method: 1, receivedAt: -1 }`, `{ endpointId: 1, validationStatus: 1, receivedAt: -1 }`, `{ endpointId: 1, signatureStatus: 1, receivedAt: -1 }`, `{ ownerId: 1, receivedAt: -1 }`, `{ expiresAt: 1 }` (TTL `0`) | Immutable snapshot; auto-deleted after `retentionDays` (1–90) |
| `event_timelines` | `{ eventId: 1, occurredAt: 1 }`, `{ expiresAt: 1 }` (TTL `0`) | Auto-deleted with parent event |
| `deliveries` | `{ endpointId: 1, idempotencyKey: 1 }` (unique), `{ eventId: 1, createdAt: -1 }`, `{ endpointId: 1, status: 1, createdAt: -1 }`, `{ expiresAt: 1 }` (TTL `0`) | Embedded `attempts` array (`responseBodySnippet` capped at 4096 bytes) |

### Delivery Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> queued: Delivery created & enqueued
    queued --> in_progress: Worker picks up job
    in_progress --> succeeded: HTTP 2xx
    in_progress --> queued: Retryable error & attempt < maxAttempts
    in_progress --> failed: Non-retryable 4xx / SSRF / missing event / final attempt
    succeeded --> [*]
    failed --> [*]
```

---

## 8. Authentication and Authorization

- **Dual-token design:** Access tokens are HS256-pinned JWTs (`sub`, `role`, default `15m`) kept only in memory on the frontend. Refresh tokens are 32-byte random hex strings sent in an `HttpOnly` cookie scoped to `path: '/api/v1/auth'`, `sameSite: env.COOKIE_SAME_SITE`, and `secure: isProduction || sameSite === 'none'`. Only their SHA-256 hash is stored in MongoDB.
- **Reuse detection:** Presenting a refresh token whose `revokedAt` is already set revokes **all** active refresh tokens for that user, clears the cookie, and returns `401`.
- **Middleware (`middleware/auth.js`):** `authenticate` verifies the JWT *and* fetches the `User` document from MongoDB so deleted or suspended users are rejected immediately without waiting for token expiry. `authorize('admin')` enforces RBAC on `/api/v1/admin/*`.
- **WebSocket auth (`realtime/socket.js`):** The `/ws` middleware performs the same HS256 JWT + MongoDB user/suspension check during handshake, and `endpoint:join` verifies `ownerId` before joining `endpoint:<endpointId>`.

---

## 9. Caching Strategy

- **Store:** Redis (`endpoint.cache.js`).
- **Key Pattern:** `endpoint:slug:<slug>`.
- **TTL:** `300` seconds (5 minutes).
- **Cached Payload:** `_id`, `ownerId`, `slug`, `isEnabled`, `retentionDays`, `signatureConfig` (including `secretEncrypted` internally for HMAC verification), and `validationRules`.
- **Invalidation:** Explicitly deleted on endpoint `PATCH`, `toggle`, `rotate-secret`, and `DELETE`.
- **Failure Behavior:** Fail-soft. Any Redis read, write, or delete failure logs a warning and falls back directly to MongoDB.

---

## 10. Background Processing and Events

Both queues are defined in `backend/src/queues/queues.js` using dedicated ioredis connections with `maxRetriesPerRequest: null` and `enableReadyCheck: false` (required by BullMQ):

| Queue | Job Name | Default Retries & Backoff | Retention | Worker Concurrency |
|---|---|---|---|---|
| `webhook-delivery` | `deliver-event` | 3 attempts, 5 s exponential | Completed: 1 h / 500; Failed: 24 h / 1000 | `env.WORKER_CONCURRENCY` (default `5`) |
| `event-cleanup` | `cleanup-endpoint-data` | 3 attempts, 5 s exponential | Completed: 1 h / 200; Failed: 24 h / 500 | `2` |

Outbound replays strip 11 hop-by-hop headers (`host`, `content-length`, `connection`, `keep-alive`, `proxy-authenticate`, `proxy-authorization`, `te`, `trailer`, `transfer-encoding`, `upgrade`, `accept-encoding`) and inject:
- `x-hooklab-replay: true`
- `x-hooklab-event-id`
- `x-hooklab-delivery-id`
- `x-hooklab-attempt`

---

## 11. External Integrations

HookLab does not integrate with any hardcoded third-party SaaS SDKs. Its external HTTP communication consists solely of:
- **Inbound:** External webhook providers calling `ALL /hooks/:slug`.
- **Outbound:** Worker `fetch()` calls replaying captured payloads to user-configured `targetUrl` / `destinationUrl` endpoints with `redirect: 'error'` and an `AbortController` timeout (`DELIVERY_TIMEOUT_MS`, default `10000` ms).

---

## 12. Security Architecture

- **Encryption at Rest:** Per-endpoint signing secrets (`whsec_<48-hex>`) are encrypted with **AES-256-GCM** using a random 12-byte IV and stored as `ivHex:authTagHex:ciphertextHex`. Raw secrets (`secretOnce`) are returned only on create and rotate; all other queries project `-signatureConfig.secretEncrypted`.
- **Signature Verification:** `verifyWebhookSignature()` strips optional `sha256=`, validates 64-char hex, computes HMAC-SHA256 over the exact raw bytes, and compares with `crypto.timingSafeEqual`.
- **SSRF Defense (`lib/ssrfGuard.js`):** Executed at endpoint create/update, replay enqueue, and worker execution (mitigating DNS rebinding). Blocks non-`http:`/`https:`, embedded credentials, `localhost` / `*.localhost`, IPv4 `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, and IPv6 `::`, `::1`, `fc00::/7`, `fe80::/10`, plus IPv4-mapped IPv6. Resolves DNS and blocks if *any* returned address is disallowed.
- **Rate Limiting:** Fixed-window Redis counters (`auth`: 10/60s, `api`: 120/60s, `replay`: 30/60s, `ingest`: 120/60s per `slug:ip`), returning `429` + `Retry-After` when exceeded and failing soft on Redis errors.
- **Input & Query Safety:** Zod `.strict()` schemas on request bodies, `escapeRegex()` for user search queries (events and admin users), strict `ownerId` scoping on every user-owned resource query, and `self-suspension` guard on admin suspend.
- **Transport & Log Hygiene:** Helmet headers, explicit CORS allowlist, `trust proxy: 1`, `X-Powered-By` disabled, and Pino redaction of auth headers, cookies, passwords, refresh tokens, and secrets.
- **Frontend Safety:** Access token kept in module memory only (not `localStorage`).

---

## 13. Errors, Reliability & Graceful Shutdown

- **Uniform error envelope:** `errorHandler.js` normalizes `AppError`, `ZodError` (`422`), Mongoose `CastError` (`400`) / `ValidationError` (`400`), duplicate key `11000` (`409`), JWT errors (`401`), body limit (`413`), malformed JSON (`400`), CORS rejection (`403`), and unhandled errors (`500`).
- **Consistency:** Replay enqueue failure rolls back the `Delivery` record via `findByIdAndDelete` so idempotency keys do not get stuck in `queued`. First event inspection uses atomic `findOneAndUpdate({ firstInspectedAt: null })` so `inspected` is logged once.
- **Graceful shutdown:** Both `server.js` and `worker.js` trap `SIGINT` and `SIGTERM` (plus `uncaughtException` in `server.js`) with a `SHUTDOWN_TIMEOUT_MS` (default `15000` ms) force-exit timer:
  - API closes Socket.IO (and adapter pub/sub clients) → HTTP server → BullMQ queues → Redis → MongoDB.
  - Worker closes both BullMQ workers → BullMQ Redis connections → Redis emitter → MongoDB.

---

## 14. Logging & Observability

- **Structured logging:** Pino (`service: 'hooklab-api'`), `pino-pretty` in development, silenced in `test`.
- **Correlation IDs:** Every request carries `req.id` and echoes `X-Request-Id`.
- **Health endpoints:**
  - `GET /health/live` — lightweight liveness probe (excluded from `pinoHttp` logs).
  - `GET /health/ready` — parallel MongoDB + Redis ping (`200` / `503`).
  - `GET /api/v1/admin/health` — admin-only view adding `uptimeSeconds` and BullMQ job counts (`waiting`, `active`, `delayed`, `failed`, `completed`) for both queues.
- **No external metrics/tracing backend** (e.g., Prometheus/OpenTelemetry) is currently wired into the repository.

---

## 15. Deployment Architecture

- **Container image (`backend/Dockerfile`):** Multi-stage `node:22-alpine` build copying only production `node_modules`, `package.json`, and `src/`. Runs as non-root `USER node`, exposes `4000`, and defines a `HEALTHCHECK` against `/health/live`.
- **Compose stack (`backend/docker-compose.yml`):**
  - `mongo` (`mongo:7`, volume `mongo_data`, healthcheck via `mongosh`)
  - `redis` (`redis:7-alpine`, `--appendonly yes`, volume `redis_data`, healthcheck via `redis-cli ping`)
  - `api` (port `4000`, `NODE_ENV=production`, waits for healthy `mongo` and `redis`, healthcheck against `/health/ready`)
  - `worker` (same image, `command: ["node", "src/worker.js"]`, waits for healthy `mongo` and `redis`, healthcheck disabled)
- **Frontend:** Built statically via `vite build`; `vite.config.js` proxies `/api`, `/health`, `/hooks`, and `/socket.io` during local development.

---

## 16. Performance and Scalability

**Implemented:**
- Compound MongoDB indexes aligned with every list/filter query pattern.
- Redis read-through slug cache (`300s` TTL) on the hot ingestion path.
- Non-blocking `Promise.all` writes for endpoint counters and timeline entries.
- Summary projections omitting `headers`, `rawBody`, and `parsedBody` from event lists, and omitting `attempts` from delivery lists.
- Bounded response snippets (`4096` bytes) and TTL auto-deletion.
- Horizontally scalable Socket.IO fan-out via `@socket.io/redis-adapter` and independent BullMQ worker concurrency.

**Recommendations (not yet implemented):**
- Add pagination to `GET /api/v1/endpoints`.
- Add rate limiting per authenticated user or endpoint on heavy search/compare queries if usage grows.
- Add structured metrics (Prometheus/OpenTelemetry) and a worker heartbeat key in Redis for real-time worker liveness monitoring.

---

## 17. Limitations and Technical Debt

| Issue | Current Behavior & Location | Impact | Suggested Improvement |
|---|---|---|---|
| Refresh token race condition | `issueSession()` runs before atomic `findOneAndUpdate({ tokenHash, revokedAt: null })` in `backend/src/modules/auth/auth.controller.js`. | Two simultaneous refresh requests with the same cookie could both issue new sessions. | Atomically revoke the old token first (or wrap rotation in a MongoDB transaction). |
| Missing env vars in `.env.example` | `backend/.env.example` omits `COOKIE_SAME_SITE`, `WORKER_CONCURRENCY`, `DELIVERY_TIMEOUT_MS`, and `RATE_LIMIT_*_MAX`. | Developers may not discover configurable tuning knobs without reading `env.js`. | Document all validated variables with defaults in `.env.example`. |
| Unpaginated endpoints list | `GET /api/v1/endpoints` fetches all user endpoints at once. | Could degrade response size for accounts with many endpoints. | Add `page`/`limit` query parameters matching the events/deliveries endpoints. |
| No default API request timeout | `frontend/src/lib/api.js` passes optional `signal` only. | Hung network requests wait for the browser's default timeout. | Add an optional `AbortController` timeout wrapper. |
| No worker heartbeat | `GET /api/v1/admin/health` reports queue counts only. | Admins cannot tell from the health endpoint whether a worker process is actively consuming jobs. | Periodically refresh a short-TTL Redis heartbeat key from `worker.js`. |
| Missing CI/CD & frontend container | No `.github/workflows/` or `frontend/Dockerfile` exist. | Tests and deployments must be run manually. | Add CI workflow running `npm test` and frontend `npm run build`. |
