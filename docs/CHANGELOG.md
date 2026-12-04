# FarmEase — Changelog

## [2026-12-04]

- Made farmer OTP consumption atomic and covered concurrent verification in the auth integration suite.
- Encrypted OTP outbox payloads and added production delivery via Resend with retry idempotency.
- Verified the API server with the memory database and the Vite proxy, including 401 and 400 responses. Backend tests and frontend type checking passed.
- **Added**:
  - Initialized `/docs` AI context system (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`).
  - Implemented `backend/` modular monolith (Express, Mongoose schemas, mandatory tenant-scoped repository layer, `runInTransaction` ACID boundary, durable `outbox_jobs` + worker, `scrypt` password hashing, MongoDB-backed sessions + CSRF, rate limiting, IST time utilities, Nashik FPO seed script).
  - Implemented unit and HTTP integration test suite (`tests/unit/securityAndUtils.test.js`, `tests/integration/authAndIsolation.test.js`, `tests/integration/bookingQueuePayment.test.js`, `tests/integration/edgeCasesAndQueries.test.js`) with 12/12 passing tests.
- **Changed**:
  - Updated `docs/REQUIREMENTS.md` P0 requirements (`REQ-001` through `REQ-022`) to `Completed` and synced `docs/CONTEXT.md` and `docs/TODO.md`.
