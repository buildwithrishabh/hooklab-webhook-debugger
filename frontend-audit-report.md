# Frontend Audit: HookLab

## Summary
HookLab's frontend is lean, well-structured, and follows strong auth/security fundamentals (`101.49 kB` gzipped JS, `0` dependency vulnerabilities, in-memory JWT access token + `HttpOnly` rotating refresh cookie, strict backend CORS allowlist). The main issues sit at the **frontend–backend seam**: un-debounced search inputs without `AbortController`, a race condition when rapidly switching selected events, a hardcoded `/health/ready` path that breaks when frontend and API live on different origins, missing pagination controls on two tables, and `dangerouslySetInnerHTML` in `JsonViewer.jsx` (currently escaped, but easy to eliminate completely).

| Area | Rating | Top issue |
|---|---|---|
| Performance | Good | Single eager bundle (`340.23 kB` raw / `101.49 kB` gzip) and regex JSON highlighting on up to 1 MB payloads |
| Frontend-backend connection | Needs work | No search debounce or `AbortController`, rapid event-selection race, hardcoded `/health/ready`, missing Deliveries/Users pagination UI |
| Security | Good | `dangerouslySetInnerHTML` in `JsonViewer.jsx` (escaped today, fragile if modified) and no production static-host CSP noted |

## Stack and scope
- **Frontend:** React `18.3.1`, Vite `6.4.6`, Tailwind CSS `4.0.0`, `react-router-dom`, `lucide-react`, `socket.io-client` (CSR SPA).
- **Backend (same monorepo, inspected for seam verification):** Express `4.21.2`, Socket.IO `4.8.4`, MongoDB/Mongoose, Redis/BullMQ, `helmet`, `cors`, Zod.
- **Measured:**
  - Production build (`npm run build`): `dist/index.html` `1.00 kB` (`0.55 kB` gzip), `dist/assets/index-DiIlnDaV.css` `47.77 kB` (`9.01 kB` gzip), `dist/assets/index-Bp-wiTH4.js` `340.23 kB` (`101.49 kB` gzip).
  - Dependency audit (`npm audit --omit=dev`): `0 vulnerabilities`.
- **Not measured:** Live Lighthouse / Core Web Vitals (no running backend/Mongo/Redis or headless Chrome session in this audit).

---

## Top 5 fixes (ranked by impact / effort)
1. **Add debounce + `AbortController` to search & detail fetches** (`EndpointDetailPage.jsx`, `AdminPage.jsx`, `api.js`) — prevents API storms on typing and stale-response overwrites when pressing `j`/`k`.
2. **Fix hardcoded `/health/ready` URL** (`api.js:125`) — derive the health origin from `VITE_API_BASE_URL` so cross-origin production deployments don't 404.
3. **Add missing pagination controls & reset `page` on search** (`AdminPage.jsx`, `EndpointDetailPage.jsx` Deliveries tab) — prevents hidden results when filtering past page 1.
4. **Replace `dangerouslySetInnerHTML` in `JsonViewer.jsx`** — render React `<span>` tokens instead, and skip syntax highlighting for payloads over ~`100 KB` to protect INP.
5. **Lazy-load routes with `React.lazy` + `Suspense`** (`App.jsx`) — splits `EndpointDetailPage` (includes `socket.io-client`) and `AdminPage` out of the initial `/login` bundle.

---

## 1. Optimization findings

- **Medium** | No route-level code splitting | `frontend/src/App.jsx:5-8` | All pages (`AuthPage`, `DashboardPage`, `EndpointDetailPage`, `AdminPage`) and `socket.io-client` ship in a single `340.23 kB` JS chunk (`101.49 kB` gzip). Users on `/login` download the full workbench and admin console. | Wrap `EndpointDetailPage` and `AdminPage` in `React.lazy(() => import(...))` with a `<Suspense fallback={<Spinner fullScreen />}>`.
- **Medium** | Full-string regex syntax highlighting on large payloads | `frontend/src/components/ui/JsonViewer.jsx:11-27,50` | Webhook bodies can reach `MAX_WEBHOOK_BODY_BYTES` (`1 MB`, `backend/src/config/env.js:36`). Running a global regex replace and injecting thousands of `<span>` nodes can block the main thread (poor INP). | Bypass highlighting when `pretty.length > 100_000` (render plain `<pre>` with a subtle badge: "Highlighting skipped for large payload").
- **Low** | Health polling runs while tab is hidden | `frontend/src/components/ui/HealthPill.jsx:17-20` | `setInterval(load, 30000)` pings `/health/ready` every 30s even in background tabs. | Guard the callback with `if (document.visibilityState === 'visible') load();` and trigger on `visibilitychange`.
- **Low** | External Google Fonts stylesheet | `frontend/index.html:10-13` | Adds a third-party stylesheet request (mitigated by `preconnect` and `display=swap`). | Acceptable for dev; for strict prod performance/privacy, self-host via `@fontsource/ibm-plex-sans` and `@fontsource/jetbrains-mono`.

---

## 2. Connection map

```mermaid
flowchart LR
  subgraph Browser["React SPA (Vite :5173 dev)"]
    UI["Pages / Components"]
    API["src/lib/api.js<br/>(fetch + in-memory JWT)"]
    WS["src/lib/socket.js<br/>(socket.io-client /ws)"]
  end

  subgraph Proxy["Vite Dev Proxy / Prod Origin"]
    P1["/api, /health, /hooks"]
    P2["/socket.io (ws: true)"]
  end

  subgraph Backend["HookLab API (:4000)"]
    EXP["Express /api/v1/*"]
    HLTH["/health/ready"]
    SIO["Socket.IO /ws namespace"]
  end

  UI --> API
  UI --> WS
  API --> P1 --> EXP
  API --> P1 --> HLTH
  WS --> P2 --> SIO
```

### Auth sequence
1. **Boot:** `AuthContext.jsx` calls `POST /api/v1/auth/refresh` with `credentials: 'include'`. Concurrent calls deduplicate via `refreshPromise` (safe under React StrictMode).
2. **Login/Register:** Stores `accessToken` strictly in module memory (`api.js:3`), backend sets `refreshToken` as `HttpOnly`, `SameSite=Lax`, `Secure` (in prod), `path: '/api/v1/auth'`.
3. **Protected calls:** `apiRequest` attaches `Authorization: Bearer <accessToken>`.
4. **401 handling:** Automatically triggers `refreshSession()` once, retries the original request, and invokes `onAuthFailure` (clears state + disconnects socket) if refresh fails.
5. **WebSocket:** `socket.js` passes `{ auth: { token: accessToken } }`; backend verifies JWT and rejects suspended users (`backend/src/modules/realtime/socket.js:32-58`).

### Endpoint inventory
| Method | Path | Called from | Auth |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | `AuthPage.jsx` | Public |
| `POST` | `/api/v1/auth/login` | `AuthPage.jsx` | Public |
| `POST` | `/api/v1/auth/refresh` | `AuthContext.jsx`, `api.js` | HttpOnly Cookie |
| `POST` | `/api/v1/auth/logout` | `AuthContext.jsx` | Cookie |
| `GET` | `/health/ready` | `HealthPill.jsx` | Public |
| `GET` | `/api/v1/endpoints` | `DashboardPage.jsx` | Bearer |
| `POST` | `/api/v1/endpoints` | `DashboardPage.jsx` | Bearer |
| `GET` | `/api/v1/endpoints/:id` | `EndpointDetailPage.jsx` | Bearer |
| `PATCH` | `/api/v1/endpoints/:id` | `EndpointDetailPage.jsx` | Bearer |
| `POST` | `/api/v1/endpoints/:id/toggle` | `DashboardPage.jsx`, `EndpointDetailPage.jsx` | Bearer |
| `POST` | `/api/v1/endpoints/:id/rotate-secret` | `EndpointDetailPage.jsx` | Bearer |
| `DELETE` | `/api/v1/endpoints/:id` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/endpoints/:id/events` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/endpoints/:id/events/compare` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/events/:id` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/events/:id/timeline` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/events/:id/deliveries` | `EndpointDetailPage.jsx` | Bearer |
| `POST` | `/api/v1/events/:id/replays` | `EndpointDetailPage.jsx` | Bearer + `Idempotency-Key` |
| `POST` | `/api/v1/endpoints/:id/replays/failed` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/endpoints/:id/deliveries` | `EndpointDetailPage.jsx` | Bearer |
| `GET` | `/api/v1/admin/stats` | `AdminPage.jsx` | Bearer (Admin) |
| `GET` | `/api/v1/admin/health` | `AdminPage.jsx` | Bearer (Admin) |
| `GET` | `/api/v1/admin/users` | `AdminPage.jsx` | Bearer (Admin) |
| `PATCH` | `/api/v1/admin/users/:id/suspend` | `AdminPage.jsx` | Bearer (Admin) |

### Connection findings
- **High** | Un-debounced search & missing `AbortController` | `EndpointDetailPage.jsx:445`, `AdminPage.jsx:206`, `api.js:66` | Every keystroke triggers an HTTP request, and fast event selection (`j`/`k`) can let an older response overwrite a newer one. | Debounce search inputs by `250ms`, pass an `AbortSignal` into `apiRequest`, and track the latest `selectedEventId` before updating state.
- **High** | No fetch timeout in `apiRequest` | `frontend/src/lib/api.js:90-95` | A hung backend connection leaves UI spinners stuck indefinitely. | Add a default `AbortSignal.timeout(15_000)` (or `AbortController` + timer) in `apiRequest`.
- **Medium** | Hardcoded `/health/ready` bypasses `VITE_API_BASE_URL` | `frontend/src/lib/api.js:125` | Breaks in production when the frontend and API are deployed on separate origins (e.g. `app.example.com` vs `api.example.com`). | Derive the health URL origin from `VITE_API_BASE_URL` (e.g., `new URL(API_BASE).origin + '/health/ready'`, falling back to `/health/ready` for relative paths).
- **Medium** | Missing pagination controls & stale `page` on filter | `AdminPage.jsx:206-219`, `EndpointDetailPage.jsx:578-643` | Changing search/status in `AdminPage` doesn't reset `pagination.page` to `1`, and neither `AdminPage` users nor `EndpointDetailPage` deliveries render Prev/Next buttons. | Reset `page: 1` when filters change and add Prev/Next controls using `totalPages`.
- **Low** | Contract safety is untyped (JS + hand-mapped fields) | `frontend/src/lib/api.js` | Response shapes match the current backend controllers, but future API changes won't be caught at compile time. | Optional: add JSDoc typedefs or generate types from an OpenAPI spec as the app grows.
- **Low** | Cross-site cookie constraint | `backend/src/modules/auth/auth.controller.js:27-32` | `SameSite: 'lax'` is great for security, but requires frontend and API to be same-site in production (same root domain or reverse proxy `/api`). | Deploy under same site (e.g., `app.domain.com` + `api.domain.com`) or proxy `/api` through the frontend origin.

---

## 3. Security findings

- **Low** | `dangerouslySetInnerHTML` used for JSON syntax highlighting | `frontend/src/components/ui/JsonViewer.jsx:101` | Currently escaped via `escapeHtml()` (lines 4–9) for `&`, `<`, `>`, so **no active XSS exploit** exists today. However, regex-built HTML is fragile if someone later edits the highlighter. | Render an array of React `<span>` token elements instead of building an HTML string.
- **Low** | Production static-host security headers not configured in frontend repo | `frontend/` (no host config present) | The backend uses `helmet()` (`backend/src/app.js:48`), but the SPA `index.html` itself will be served by a static host/CDN in production. | Configure `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `X-Frame-Options: DENY` on your static host (Vercel/Netlify/Nginx/Cloudflare).
- **Pass (verified clean)** | Token storage | `frontend/src/lib/api.js:3` | Access token is memory-only; zero `localStorage`, `sessionStorage`, or `document.cookie` usage found across `frontend/src`.
- **Pass (verified clean)** | Dependencies | `npm audit --omit=dev` | `0` known vulnerabilities.
- **Pass (verified clean)** | Secrets & env vars | `frontend/.env.example`, grep scan | Only `VITE_API_BASE_URL` and `VITE_WS_URL` are exposed; no API keys or secrets in client source.
- **Pass (verified clean)** | CORS allowlist | `backend/src/app.js:50-65`, `backend/src/modules/realtime/socket.js:18-27` | Explicit `Set(env.CORS_ORIGIN)` allowlist with `credentials: true`; no wildcard `*`.

---

## Quick wins vs larger work
- **Quick wins (< 1 hour):** Fix hardcoded `/health/ready` URL, add `15s` request timeout, debounce search + reset `page: 1`, add Prev/Next buttons to Admin Users & Deliveries tables, pause `HealthPill` polling when tab is hidden, replace `dangerouslySetInnerHTML` with JSX token spans + `100 KB` highlight cap.
- **Larger work:** Route-level code splitting (`React.lazy`), OpenAPI/JSDoc contract types, production CSP headers on deployment host, live Lighthouse verification once backend + Redis + Mongo are running.

## Suggested next steps
If you'd like, I can apply all the **Quick wins** + **route-level code splitting** right now and re-verify `npm run build`.
