# HookLab — Project Audit Report

**Audit Date:** 2026-12-31  
**Mode:** Audit-only (no source code modified during this audit)  
**Target Scale Assumption:** ~100 concurrent users (assumed because no target concurrency was specified)  
**Stack:** Express 4 + Mongoose 8 (MongoDB) + ioredis + BullMQ 6 (Redis) + Socket.IO 4 (backend) | React 18 + Vite 6 + Tailwind CSS 4 + React Router 7 (frontend)

---

## 1. Overall Verdict & Top Blockers

**Overall Verdict: Not ready for public production launch (Ready with fixes for controlled/staging use).**

The core architecture is clean, well-structured, and mostly tested (`64/64` non-Redis tests passing after recent fixes, clean Vite build, zero XSS sinks found, proper AES-256-GCM secret encryption and timing-safe HMAC checks). However, **four concrete launch blockers** remain:

1. **CRITICAL — Cross-process live replay updates are broken at runtime:** `worker.js` publishes `delivery:updated` via `@socket.io/redis-emitter`, but `socket.js` never attaches `@socket.io/redis-adapter` (not even installed). Live replay status updates never reach browser clients.
2. **HIGH — Zero rate limiting on any endpoint:** Public webhook ingestion (`/hooks/:slug`), auth (`/login`, `/register`, `/refresh`), and replay triggers have no Redis-backed rate limiting (`429`), despite being required in `docs/SECURITY.md`.
3. **HIGH — Backend dependency vulnerabilities (`5 CRITICAL`, `1 HIGH`, `3 MODERATE`):** Direct dependencies `mongoose` (via `mongodb` driver) and `zod` (`<4.6.6`) have critical/high advisories; dev deps `vitest`/`vite`/`tinypool` also carry critical advisories.
4. **HIGH — Missing CI/CD, production `Dockerfile`s, and load testing:** No `.github/workflows/`, no `Dockerfile`, no `k6` scripts, and minimal `README.md`.

---

## 2. Feature Inventory & Verdict Table

| Feature | Implementation Paths | Verdict | Evidence | Main Issue |
|---|---|---|---|---|
| **Health Checks (`/health/live`, `/health/ready`)** | `backend/src/modules/health/health.routes.js`, `config/mongo.js`, `config/redis.js` | **Ready** | Verified | None (`7/7` tests pass). |
| **Auth & Token Rotation** | `backend/src/modules/auth/*`, `middleware/auth.js`, `frontend/src/context/AuthContext.jsx` | **Ready with fixes** | Verified / Read | No rate limit on `/auth/*`; `sameSite: 'lax'` blocks refresh cookies on cross-origin deploys. |
| **Endpoint Management (CRUD + Secrets)** | `backend/src/modules/endpoints/*`, `lib/crypto.js`, `frontend/src/components/endpoints/*` | **Ready** | Verified | SSRF check now runs on create/update; AES-256-GCM encryption + one-time secret exposure verified (`5/5` tests pass). |
| **Webhook Ingestion (`/hooks/:slug`)** | `backend/src/modules/ingestion/*`, `middleware/rawBody.js`, `endpoint.cache.js` | **Ready with fixes** | Verified | No rate limiting on public `/hooks/:slug`; raw stream drain fixed. |
| **Event History, Filtering & Timeline** | `backend/src/modules/events/*`, `frontend/src/components/events/EventDetailPanel.jsx` | **Ready with fixes** | Verified / Read | Unindexed regex scan on `rawBody`/`path` can slow down large collections. |
| **HMAC Signature Verification** | `backend/src/lib/hmac.js`, `ingestion.controller.js` | **Ready** | Verified | Uses `crypto.timingSafeEqual` over raw bytes; never drops invalid events. |
| **Payload Validation Rules** | `backend/src/lib/payloadValidator.js`, `ingestion.controller.js` | **Ready** | Verified | Skips non-JSON cleanly; logs `validation_failed` without rejecting capture. |
| **Request Comparison (Diff)** | `backend/src/lib/eventDiff.js`, `CompareModal.jsx` | **Ready** | Verified | Deterministic diff with owner isolation (`404` on cross-user access). |
| **Live Request Inspector (Socket.IO)** | `backend/src/modules/realtime/socket.js`, `workerEmitter.js`, `frontend/src/lib/socket.js` | **Not ready** | Read / Verified | `webhook:received` works on single API instance, but **`delivery:updated` from `worker.js` is broken** (missing `@socket.io/redis-adapter`). Also breaks horizontal scaling of API servers. |
| **Event Replay & BullMQ Worker** | `backend/src/modules/deliveries/*`, `queues/queues.js`, `worker.js`, `lib/ssrfGuard.js` | **Ready with fixes** | Verified (mocked) / Unknown (live Redis) | Enqueue failure rollback & `$group` aggregation fixed; UI status filter mismatch (`delivering`/`retrying` vs `in_progress`); live Redis tests skipped because Redis was offline. |
| **Admin Dashboard & Controls** | `backend/src/modules/admin/*`, `frontend/src/pages/AdminPage.jsx` | **Ready with fixes** | Verified | Works and enforces `admin` RBAC (`6/6` tests pass); `listUsers` uses unindexed regex search. |
| **Rate Limiting** | *(missing)* | **Not ready** | Verified | Documented in `docs/SECURITY.md` but completely absent in code. |
| **CI/CD, Docker, Load Testing & Docs** | `docker-compose.yml` only; `README.md` (1 line) | **Not ready** | Verified | No `Dockerfile`, no GitHub Actions CI, no `k6` scripts, no deployment docs. |

---

## 3. Findings by Severity

### Critical

1. **Cross-process `delivery:updated` WebSocket events cannot reach clients** — **Read / Verified**
   - **Location:** `backend/src/modules/realtime/socket.js` (lines 17–28), `backend/src/modules/realtime/workerEmitter.js` (lines 19–27), `backend/package.json`
   - **What happens:** `worker.js` emits `delivery:updated` via `@socket.io/redis-emitter` into Redis pub/sub, but `socket.js` never configures `@socket.io/redis-adapter` (and the package is not installed). Consequently, connected clients never receive live replay updates from the worker, and running >1 API instance also splits Socket.IO rooms.
   - **Why tests missed it:** `phase3-replay.test.js` mocks `workerEmitter.js` directly instead of testing real Redis pub/sub delivery.
   - **Fix:** Install `@socket.io/redis-adapter`, attach `createAdapter(pubClient, subClient)` in `initRealtimeServer()`, and add an integration test over real Redis.

### High

2. **No Redis-backed rate limiting on any route** — **Verified**
   - **Location:** `backend/src/app.js`, `backend/src/modules/auth/auth.routes.js`, `backend/src/modules/ingestion/ingestion.routes.js`, `backend/src/modules/deliveries/delivery.routes.js`
   - **What happens:** Brute-force attacks against `/api/v1/auth/login`, `/register`, `/refresh`, replay flooding, and webhook ingestion spam are completely unthrottled.
   - **How to reproduce:** `Select-String` across `backend/src` for `rate.?limit|429|Retry-After` returns zero matches.
   - **Fix:** Add Redis-backed rate-limiting middleware matching `docs/SECURITY.md` limits (Auth `10/min`, API `120/min`, Replay `30/min`, Ingestion `120/min` per slug+IP) returning `429` + `Retry-After`.

3. **Dependency vulnerabilities in `backend` (`5 CRITICAL`, `1 HIGH`, `3 MODERATE`)** — **Verified (`npm audit`)**
   - **Location:** `backend/package.json`, `backend/package-lock.json`
   - **Details:**
     - `CRITICAL`: `mongoose` (direct) via `mongodb` (`3.3.3 - 7.9.0-dev...`) — SRV validation redirection and timeout reply exposure.
     - `HIGH`: `zod` (direct, `<4.6.6`) — memory exhaustion on oversized constrained collections.
     - `CRITICAL` (dev): `vitest` (direct), `vite`, `tinypool`, `esbuild`, `@vitest/mocker`, `vite-node`.
   - **Frontend audit:** `0` vulnerabilities.
   - **Fix:** Upgrade `mongoose` (to patched `mongodb` driver range), plan `zod` upgrade (test v4 migration carefully), and upgrade `vitest`/`vite` dev deps. Re-run `npm audit` and test suite after upgrading.

### Medium

4. **Frontend delivery status filter enum mismatch** — **Read**
   - **Location:** `frontend/src/pages/EndpointDetailPage.jsx` (line 52) vs `backend/src/modules/deliveries/delivery.model.js` (line 46)
   - **What happens:** Frontend dropdown offers `['', 'queued', 'delivering', 'retrying', 'succeeded', 'failed']`, while backend enum only accepts `['queued', 'in_progress', 'succeeded', 'failed']`. Filtering by `delivering` or `retrying` cannot match valid records (and will fail Zod validation if strictly checked).
   - **Fix:** Update `DELIVERY_STATUSES` in `EndpointDetailPage.jsx` to match the backend enum (`in_progress`).

5. **No production `Dockerfile`, CI workflow, or load test suite** — **Verified**
   - **Location:** Repository root (only `docker-compose.yml` exists for local Mongo/Redis)
   - **What happens:** No automated lint/test/build gate on PRs, no reproducible container image for API/worker/frontend, and no measured capacity baseline.
   - **Fix:** Add multi-stage `Dockerfile`s, `.github/workflows/ci.yml` (with MongoDB & Redis service containers), and `k6` scripts targeting `/hooks/:slug`.

6. **Per-request database lookup in `authenticate` middleware & Socket.IO handshake** — **Read**
   - **Location:** `backend/src/middleware/auth.js` (line 20), `backend/src/modules/realtime/socket.js` (line 39)
   - **What happens:** Every authenticated HTTP call runs `User.findById(decoded.sub)` to check `isSuspended` and `role`. Correct for immediate revocation, but adds 1 extra MongoDB read per API request under load (acceptable at ~100 concurrent users with indexes, becomes a hotspot at higher RPS).
   - **Fix:** Optionally cache `{ role, isSuspended }` in Redis for 30–60s with explicit invalidation on suspension/role change.

### Low

7. **Cross-origin production cookie constraint (`sameSite: 'lax'`)** — **Read**
   - **Location:** `backend/src/modules/auth/auth.controller.js` (lines 23–33)
   - **What happens:** Works when frontend and backend share the same site/proxy. Fails to send the `refreshToken` cookie if deployed on separate domains (e.g., Vercel + Render).
   - **Fix:** Make `sameSite` configurable via env (`COOKIE_SAME_SITE=lax|none`) or deploy behind a same-domain reverse proxy.

8. **Unindexed regex search in `listEvents` & `listUsers`** — **Read**
   - **Location:** `backend/src/modules/events/event.controller.js` (lines 94–101), `backend/src/modules/admin/admin.controller.js` (lines 96–99)
   - **What happens:** `escapeRegex` prevents ReDoS, but `$or: [{ rawBody: /.../i }, { path: /.../i }]` causes collection/index-subset scans on large histories.
   - **Fix:** Enforce a minimum search length or add a MongoDB text index for `rawBody`/`path` if search latency grows.

9. **Minimal `README.md` & missing lint scripts** — **Verified**
   - **Location:** `README.md` (1 line), `backend/package.json`, `frontend/package.json`
   - **Fix:** Document local setup, env vars, scripts, and architecture; add ESLint scripts to both packages.

10. **Positive Security Note — XSS & Secret Hygiene** — **Verified**
    - Zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, or `new Function` in `frontend/src`.
    - Pino redacts `authorization`, `cookie`, `set-cookie`, `password`, `refreshToken`, `secret`, `secretEncrypted`, and `secretOnce`.

---

## 4. Capacity & Scaling Notes (Estimate — Not Load-Tested)

Because no `k6` load test has been executed yet, capacity cannot be claimed as measured. Estimates for **~100 concurrent users**:

- **API Ingestion (`/hooks/:slug`):** Uses Redis read-through cache (`endpointCache`, 300s TTL) + parallel writes (`WebhookEvent.create` + `$inc eventCount` + `EventTimeline.create`). Should comfortably handle ~100 concurrent users on a single Node 20 container if MongoDB has working-set RAM and proper indexes (already defined on `webhook_events`, `deliveries`, `endpoints`).
- **Primary Bottleneck #1 — Socket.IO Multi-Instance / Worker Relay:** Broken without `@socket.io/redis-adapter`.
- **Primary Bottleneck #2 — MongoDB `WebhookEvent` Size & Regex Search:** Each event stores up to 1MB `rawBody` plus parsed JSON + headers; high webhook volume + unindexed regex search will increase I/O and RAM pressure quickly. TTL indexes (`expiresAt`, default 30 days) mitigate long-term growth.
- **Primary Bottleneck #3 — BullMQ Worker Concurrency:** `WORKER_CONCURRENCY` defaults to `5` with `10s` timeout. If slow target servers stall, 5 slow deliveries block the queue. Adjust concurrency or add per-endpoint rate fairness for higher volume.

---

## 5. Suggestions (Three Separate Lists)

### A. Improvements to Existing Features
| Suggestion | User Benefit | Effort | Risk | Priority |
|---|---|---|---|---|
| Wire `@socket.io/redis-adapter` | Live replay status updates actually work in browser + supports multi-instance API | S | Low | **P0** |
| Fix `DELIVERY_STATUSES` UI enum mismatch | Filtering deliveries by `in_progress` works accurately | S | Low | **P0** |
| Add Redis-backed rate limiting | Protects auth, replays, and ingestion from abuse/accidental loops | M | Low | **P0** |
| Patch `mongoose`/`mongodb` & `zod` vulnerabilities | Closes 5 critical + 1 high advisory | M | Med | **P1** |
| Cache user `{ role, isSuspended }` in Redis (30s) | Cuts 1 MongoDB read per authenticated request | S | Low | **P2** |

### B. Missing Essentials Users Expect
| Suggestion | User Benefit | Effort | Risk | Priority |
|---|---|---|---|---|
| Complete `README.md` + `.env.example` notes | Developers can run the project locally in minutes | S | Low | **P1** |
| Production `Dockerfile`s + GitHub Actions CI | Reliable, repeatable builds & PR safety gate | M | Low | **P1** |
| `k6` load test script for `/hooks/:slug` | Measures real throughput/latency before launch | S | Low | **P2** |
| Explicit `COOKIE_SAME_SITE` env flag | Smooth cross-origin deployment (e.g., Vercel + Render) | S | Low | **P2** |

### C. New Feature Ideas
| Suggestion | User Benefit | Effort | Risk | Priority |
|---|---|---|---|---|
| Custom replay headers editor in `ReplayModal` | Lets developers tweak auth/signature headers before replaying | S | Low | **P2** |
| Bulk event delete / "clear all events" per endpoint | Quick cleanup during local debugging without deleting the endpoint | S | Low | **P2** |
| OpenAPI / Swagger docs generated from Zod schemas | Interactive API explorer for developers integrating with HookLab | M | Low | **P3** |
| Signed outbound replay toggle (re-sign with endpoint HMAC secret) | Tests signature-verifying downstream receivers cleanly | S | Low | **P3** |

*(Note: `buildCurlSnippet` already exists in `frontend/src/lib/format.js`, so `curl` export is partially built already.)*

---

## 6. What Was Not Checked

- **Live Redis + BullMQ integration (`2` skipped tests):** `tests/integration/real-redis-bullmq.test.js` skipped 2 tests because Redis was not running in the local environment during the audit.
- **Interactive Browser Walkthrough:** Did not open the running frontend + backend in a browser to click through every flow end-to-end (backend/Mongo/Redis stack wasn't booted).
- **Load Testing:** No `k6` / benchmark run was executed (no load test scripts exist yet).
- **Type Checking / Linting:** Neither `backend/package.json` nor `frontend/package.json` defines lint or typecheck scripts.
- **Live Hosting / Production Config:** No deployment manifests (`render.yaml`, etc.) exist in the repository to inspect.

---

## 7. Ordered Action Plan

1. **Fix live Socket.IO relay (P0):** Install & attach `@socket.io/redis-adapter` in `socket.js` and add a real Redis pub/sub integration test.
2. **Fix frontend status filter mismatch (P0):** Change `delivering`/`retrying` to `in_progress` in `EndpointDetailPage.jsx`.
3. **Implement Redis rate limiting (P0):** Add configurable middleware for auth, API, replay, and `/hooks/:slug`.
4. **Resolve `npm audit` vulnerabilities (P1):** Upgrade `mongoose` (and dev deps `vitest`/`vite`), evaluate `zod` upgrade, and re-run full tests.
5. **Add Phase 6 infrastructure (P1):** Production `Dockerfile`s, GitHub Actions CI, `k6` load test script, and a complete `README.md`.
6. **Verify end-to-end with Docker services running:** Boot MongoDB + Redis (`docker compose up -d`), run all tests (confirming the 2 Redis tests pass), and perform a quick browser smoke test.
