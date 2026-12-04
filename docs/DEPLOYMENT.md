# FarmEase — Deployment & Operations

## Environment Variables (`backend/.env.example`)
- `NODE_ENV` — `development` | `test` | `production`
- `PORT` — HTTP server port (default `4000`)
- `APP_URL` — Public application origin for links
- `CORS_ORIGIN` — Comma-separated allowed frontend origins (e.g., `http://localhost:3000`)
- `MONGODB_URI` — MongoDB Replica Set connection string (required in production/staging)
- `DB_DRIVER` — `mongoose` (default when `MONGODB_URI` is set) or `memory` (local/test fallback without external `mongod`)
- `SESSION_SECRET` — Random >=32 char secret for HMAC/cookie integrity
- `OTP_HMAC_SECRET` — Random >=32 char secret for hashing OTP codes
- `OPS_PROVISIONING_SECRET` — Secret required for control-plane `/api/v1/ops/*` endpoints
- `SESSION_IDLE_MINUTES` — Idle timeout in minutes (default `30`)
- `SESSION_TTL_HOURS` — Absolute session lifetime in hours (default `12`)
- `EMAIL_PROVIDER` - `console` for local development or `resend` for production.
- `EMAIL_FROM` and `RESEND_API_KEY` - Set the sender on a verified Resend domain and supply a sending API key.
- Keep `OTP_HMAC_SECRET` identical in the API and worker. Rotating it invalidates outstanding OTPs and their encrypted delivery payloads. Pending plaintext OTP jobs from previous builds are discarded on processing; users can request a new code.
- `OUTBOX_POLL_INTERVAL_MS` — Worker polling interval (default `2000`)
- `LOG_LEVEL` — `info` | `debug` | `warn` | `error`

## Commands (from `backend/`)
- Install dependencies: `npm install`
- Run seed script (MongoDB): `npm run seed`
- Start API + in-process worker (dev): `npm run dev`
- Start API server (production): `npm start`
- Start standalone worker (production): `npm run worker`
- Run test suite: `npm test`

## Production Deployment Architecture
- Run `>= 2` stateless API container replicas behind a TLS-terminating load balancer / CDN (`/` static React build, `/api/*` proxied to Node.js backend).
- Run `>= 1` `npm run worker` container replica polling MongoDB `outbox_jobs`.
- Connect to a **MongoDB Replica Set** (minimum 3 nodes / Atlas M10+) so ACID transactions and `readPreference: 'primary'` work reliably.
- Configure `GET /api/v1/health` as container liveness/readiness probe.
- Enable daily automated MongoDB snapshots (`RPO <= 24h`, `RTO <= 4h`) and alert on sustained `>2%` 5xx rate or outbox quarantined jobs.
