# PROJECT MEMORY

## Current State
- FarmEase Phase 1 (P0) Express backend implemented. Local HTTP verification is complete with the memory database and Vite proxy.
- Backend tests pass (12/12), including concurrent OTP verification. Frontend TypeScript checks pass.

## Completed
- Tenant-scoped centre/slot discovery, auth and staff provisioning, booking/postponement, officer queue, procurement, payment verification and audit.
- Atomic OTP consumption, encrypted delivery outbox, and production Resend adapter.
- Live health, unauthorized request and validation response verified through Vite.

## In Progress
- Production integration verification awaits a MongoDB replica set and Resend credentials.

## Important Decisions
- Use mandatory tenant-scoped repositories, MongoDB transactions, opaque cookie sessions with CSRF, and a versioned booking/queue document.
- Use the memory adapter for local tests and Resend for production OTP delivery. Keep the API and worker OTP secret in sync.

## Important Constraints
- REST under `/api/v1`, operational dates in `Asia/Kolkata`. Payments track verification status only.
- P1/P2 requirements are deferred per REQUIREMENTS.md. The SPA still uses local demo state.

## Known Issues
- Live MongoDB transactions and production email delivery are unverified without external credentials.

## Next Actions
- Verify against a provisioned MongoDB replica set and verified Resend sender.
- Wire the React flows to the REST API in the frontend integration milestone.

## Important Files
- `backend/src/server.js` and `backend/src/app.js`: API startup and middleware.
- `backend/src/services/` and `backend/src/repositories/`: business rules and persistence.
- `backend/src/jobs/outboxWorker.js`: OTP, telemetry and reconciliation.
- `docs/API_CONTRACT.md`, `docs/DATABASE.md` and `docs/DEPLOYMENT.md`: contracts and deployment.
