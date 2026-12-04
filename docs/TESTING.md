# FarmEase — Testing Strategy

## Test Runner & Structure
- Uses Node.js built-in test runner (`node --test`) in `backend/tests/`:
  - `tests/unit/` — pure unit tests for validators, password hashing, token formatting, IST date helpers, state machine guards, and outbox retry backoff.
  - `tests/integration/` — full HTTP API integration tests against Express `app.js` using Node's `fetch` / ephemeral test server and transactional in-memory/MongoDB store.

## Priority Coverage Matrix
1. **Authentication & Session Security (`FR-AUTH-01..06`, `NFR-07..09`)**:
   - Farmer registration validation, duplicate email non-enumeration, OTP generation/expiry/5-attempt lockout/60s resend cooldown & prior-code invalidation.
   - Login with wrong password, unverified account rejection, session cookie flags, CSRF rejection when header missing/invalid, 30-min idle expiry, logout replay rejection.
   - Self-registration cannot escalate to `officer`/`admin`.
2. **Multi-Tenant & Role Authorization (`FR-AUTH-05`, Arch 04)**:
   - Farmer blocked from officer/admin endpoints (`403`) and cannot read/postpone another farmer's booking (`404`/`403`).
   - Officer blocked from another centre's queue entries (`403`) and from admin payment verification (`403`).
   - Tenant A actor/queries isolated from Tenant B records (`403`/`404`).
3. **Booking Concurrency & Idempotency (`FR-BKG-03..06`, `NFR-05`)**:
   - Concurrent `Promise.all` requests for the final remaining slot capacity (`capacity - bookedCount === 1`): exactly 1 succeeds (`201`) and the other receives `409 CAPACITY_EXHAUSTED`.
   - Duplicate active booking for same farmer/centre/date rejected (`409 DUPLICATE_ACTIVE_BOOKING`).
   - Retry with same `idempotencyKey` returns original booking and token without decrementing capacity twice.
4. **Postponement Atomicity & Races (`FR-PST-01..03`)**:
   - Successful postpone atomically moves capacity, sets source `Superseded`, creates replacement `Waiting` booking with new token.
   - Postpone to full slot fails cleanly leaving original booking `Waiting` and capacity unchanged.
   - Postpone on `Called` booking rejected (`409 CONFLICT`).
5. **Queue State Machine & Procurement/Payment Integrity (`FR-QUE-01..07`, `FR-PRC-01..02`, `FR-ADM-01..04`)**:
   - Valid transitions `Waiting -> Called -> In Progress -> Completed`, `Waiting|Called -> Skipped` with reason.
   - Concurrent officer `call`/`start`/`complete` with stale `expectedVersion`: one wins, loser gets `409 CONFLICT`.
   - Completion atomically creates 1 `ProcurementRecord` + 1 `Pending` `PaymentRecord`.
   - Admin payment verify `Pending -> Paid` succeeds once; identical replay is idempotent; conflicting evidence or reversal is rejected (`409 CONFLICT`); audit event persisted.
6. **Outbox Worker & Reconciliation (`FR-SYS-03`, `FR-SYS-04`)**:
   - Worker claims `pending` jobs, processes OTP/analytics/reconciliation idempotently, and quarantines jobs exceeding `maxAttempts`.
