# HookLab frontend

React/Vite workspace for the HookLab API in `../backend`.

## Run locally

1. Start the backend from `../backend` with Docker Compose.
2. Install frontend dependencies with `npm install`.
3. Run `npm run dev` and open `http://localhost:5173`.

The default `/api/v1`, `/health`, `/hooks`, and Socket.IO requests are proxied to `http://localhost:4000`. For a separately hosted frontend, copy `.env.example` to `.env.local` and set `VITE_API_BASE_URL` to the API base URL. `VITE_WS_URL` may be an API origin or an origin ending in `/ws`.

## Included flows

- Account registration, sign in, refresh-cookie session renewal, and sign out
- Endpoint creation and configuration, one-time secret display, enable/pause, rotation, and delete
- Realtime event stream, search and status/date filters, request inspection, timeline, and event comparison
- Single and failed-event batch replay, delivery filtering, and per-attempt response details
- Admin metrics, service readiness/queue-access view, account search, suspension, and reactivation

Profile editing and a worker heartbeat are not exposed by the current backend API, so the UI identifies those limits instead of presenting unavailable controls.
