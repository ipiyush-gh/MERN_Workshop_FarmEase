# FarmEase — Backend TODO

## Phase 1 — Pilot MVP Backend
- [x] Inspect PRD, Architecture Diagram, and Frontend SPA
- [x] Initialize `/docs` AI Context System
- [x] Backend project configuration (`backend/package.json`, `.env.example`, `env.js`, `logger.js`, `database.js`)
- [x] Error handling & response utilities (`AppError`, `asyncHandler`, `errorHandler`, `response`, `istTime`)
- [x] Database models & mandatory tenant-scoped repository layer (Mongoose + transactional in-memory test adapter)
- [x] Auth, session, CSRF, RBAC, tenant context, and rate-limiting middlewares
- [x] Auth & Staff provisioning module (`register`, `verify-otp`, `resend-otp`, `login`, `logout`, `me`, `csrf`, `/ops/staff`)
- [x] Centres & Slots module (`GET /centres`, `GET /centres/:centreId/slots`, `/ops/slots`)
- [x] Bookings & Postponement module (`POST /bookings`, `POST /bookings/:id/postpone`, `GET /bookings/me`, `GET /bookings/:id`)
- [x] Officer Queue & Procurement completion module (`GET /officer/queue`, `call`, `start`, `skip`, `complete`, `GET /procurements`)
- [x] Admin Payments & Audit module (`GET /admin/payments`, `POST /admin/payments/:id/verify`, `GET /admin/audit-events`)
- [x] Durable Outbox Worker (`SEND_OTP_EMAIL`, `ANALYTICS_EVENT`, `RECONCILIATION_CHECK`)
- [x] Seed data script matching Nashik FPO pilot dataset
- [x] Unit & HTTP integration tests (12/12 passing in `DB_DRIVER=memory` mode)
- [x] Update `backend/README.md`, `CHANGELOG.md`, and mark completed requirements
- [x] Verify live API startup, memory database, Vite proxy, authorization and validation responses
- [ ] Verify live MongoDB transactions and production OTP delivery with a provisioned replica-set `MONGODB_URI`, verified `EMAIL_FROM`, and `RESEND_API_KEY`

## Phase 2 — Fast-Follow (P1 / Deferred)
- [ ] Account recovery / password reset flow (`FR-AUTH-07`)
- [ ] Approved skipped-entry recovery (`FR-QUE-08`)
- [ ] Scoped CSV operational export with audit logging (`FR-ADM-05`)
- [ ] Wire existing React frontend (`src/store/FarmEaseContext.tsx`, `SignInView.tsx`) to backend REST APIs
