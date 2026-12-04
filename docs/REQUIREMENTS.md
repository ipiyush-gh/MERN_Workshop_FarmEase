# FarmEase — Backend Requirements

Derived from `public/assets/aistudio/FarmEase_PRD_fe673b68.pdf` (§9 Functional Requirements, §12 Non-Functional Requirements) and `public/assets/aistudio/FarmEase_SaaS_Architecture_91c48141.pdf`.

## Functional Requirements (P0 MVP)

| ID | Description | Source | Priority | Backend Impact | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| REQ-001 | Farmer registration with validated identity/contact fields (name, unique email, phone, village, password); create unverified account without enumeration on duplicate email. | PRD FR-AUTH-01 | High (P0) | `POST /api/v1/auth/register`, User model, email uniqueness check, validator | Completed |
| REQ-002 | Verify farmer email via 6-digit OTP (5 min TTL, max 5 attempts, 60s resend cooldown; resend invalidates prior code; async outbox delivery). | PRD FR-AUTH-02, NFR-09 | High (P0) | `POST /api/v1/auth/verify-otp`, `POST /api/v1/auth/resend-otp`, OtpChallenge model, Outbox job | Completed |
| REQ-003 | Authenticate verified users with email + password; generic error on invalid/unverified; throttle repeated failures. | PRD FR-AUTH-03, NFR-07 | High (P0) | `POST /api/v1/auth/login`, `scrypt` verification, auth rate limiter | Completed |
| REQ-004 | Maintain durable MongoDB server sessions with HttpOnly/SameSite cookies, session rotation on login, 30 min idle timeout, CSRF protection, and logout invalidation. | PRD FR-AUTH-04, NFR-08 | High (P0) | Session model, session/CSRF middleware, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` | Completed |
| REQ-005 | Enforce role, tenant, centre, and resource ownership authorization server-side (deny by default). | PRD FR-AUTH-05, Arch 04 | High (P0) | Tenant context & RBAC middleware, mandatory tenant-scoped repositories | Completed |
| REQ-006 | Provision officer and administrator roles through trusted process only; self-registration locked to `farmer`; disabled staff lose access immediately. | PRD FR-AUTH-06 | High (P0) | StaffAssignment model, Membership model, trusted provisioning CLI/service + restricted admin endpoint | Completed |
| REQ-007 | Farmer views active procurement centres within tenant scope. | PRD FR-BKG-01 | High (P0) | `GET /api/v1/centres`, Centre model & repository | Completed |
| REQ-008 | Farmer views available slots by centre and date (`open`/`full`/`closed`), governed by server time (`Asia/Kolkata`). | PRD FR-BKG-02 | High (P0) | `GET /api/v1/centres/:centreId/slots`, Slot model & repository | Completed |
| REQ-009 | Farmer books an eligible slot atomically, preventing duplicate active booking per farmer/centre/date (A2) and concurrent overbooking, supporting `idempotencyKey` replay. | PRD FR-BKG-03, FR-BKG-04 | High (P0) | `POST /api/v1/bookings`, MongoDB transaction, atomic `$inc` capacity guard | Completed |
| REQ-010 | Every committed booking creates a globally unique queue token and initial `Waiting` queue state atomically. | PRD FR-BKG-05, FR-BKG-06 | High (P0) | Token generator, unique index on `token`, BookingQueueEntry model | Completed |
| REQ-011 | Operations provisions valid slot inventory (non-overlapping/valid capacity, capacity cannot fall below `bookedCount`). | PRD FR-BKG-07 | High (P0) | Trusted slot provisioning service & seed/admin operation | Completed |
| REQ-012 | Farmer views postponement eligibility and atomically postpones own `Waiting` booking to another open slot at the same centre, marking original `Superseded`, releasing source capacity, and issuing a new token. | PRD FR-PST-01..03, A3 | High (P0) | `POST /api/v1/bookings/:bookingId/postpone`, atomic transaction + version check | Completed |
| REQ-013 | Farmer views own current and historical bookings, procurement progress, linked procurement record, and payment status with explicit refresh timestamp. | PRD FR-TRK-01..04 | High (P0) | `GET /api/v1/bookings/me`, `GET /api/v1/bookings/:bookingId` | Completed |
| REQ-014 | Officer views assigned centre daily queue (`Waiting`, `Called`, `In Progress`) and daily terminal history (`Completed`, `Skipped`); other centre data blocked. | PRD FR-QUE-01, FR-QUE-07 | High (P0) | `GET /api/v1/officer/queue`, centre-scoped predicate | Completed |
| REQ-015 | Officer transitions queue entries with optimistic version concurrency: `Waiting -> Called`, `Called -> In Progress`, `Waiting|Called -> Skipped` (approved reason required). | PRD FR-QUE-02..04, FR-QUE-06 | High (P0) | `POST /api/v1/officer/queue/:bookingId/call`, `/start`, `/skip` | Completed |
| REQ-016 | Officer completes `In Progress` entry with validated procurement fields (`commodity`, `quantityQtl`, `qualityGrade`, `moisturePct`, `notes`), atomically creating 1 ProcurementRecord and 1 `Pending` PaymentRecord. | PRD FR-QUE-05, FR-PRC-01, FR-PRC-02 | High (P0) | `POST /api/v1/officer/queue/:bookingId/complete`, atomic transaction | Completed |
| REQ-017 | Authorized users view relevant procurement records (farmer: own, officer: assigned centre, admin: tenant scope). | PRD FR-PRC-03 | High (P0) | `GET /api/v1/procurements`, scoped repository queries | Completed |
| REQ-018 | Administrator views and filters procurement/payment records by centre, status, and date within tenant scope. | PRD FR-ADM-01 | High (P0) | `GET /api/v1/admin/payments` | Completed |
| REQ-019 | Administrator updates verified `Pending` payment to `Paid` with required external evidence reference (`evidenceRef`), optimistic version check, idempotent identical replay, and immutable audit log. Terminal `Paid` status cannot be reversed in ordinary UI. | PRD FR-ADM-02..04 | High (P0) | `POST /api/v1/admin/payments/:paymentId/verify` | Completed |
| REQ-020 | Record immutable audit events for sensitive actions (Auth, Booking, Queue, Procurement, Payment) without secrets/OTPs; authorized admin retrieval. | PRD FR-SYS-02, §18 | High (P0) | AuditEvent model, `GET /api/v1/admin/audit-events` | Completed |
| REQ-021 | Instrument deduplicated outbox events for critical funnel/operational actions and run background worker for OTP delivery, telemetry, and link reconciliation. | PRD FR-SYS-03, FR-SYS-04, §17 | High (P0) | OutboxJob model, `src/jobs/outboxWorker.js`, reconciliation check | Completed |
| REQ-022 | Health check endpoint and structured request correlation IDs (`X-Request-Id`). | PRD NFR-04, NFR-17, Arch 05 | High (P0) | `GET /api/v1/health`, request logger middleware | Completed |

## Deferred Requirements (P1 / P2 — Out of MVP Scope unless noted)

| ID | Description | Source | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| REQ-023 | Automated account recovery / password reset flow. | PRD FR-AUTH-07 | Medium (P1) | Deferred (P1) |
| REQ-024 | Skipped entry recovery under approved policy. | PRD FR-QUE-08 | Medium (P1) | Deferred (P1) |
| REQ-025 | Operational reporting / CSV export with redaction & audit logging. | PRD FR-ADM-05 | Medium (P1) | Deferred (P1) |
| REQ-026 | Optional queue position / estimated wait time display. | PRD FR-TRK-05 | Low (P2) | Deferred (P2) |

## Explicit Assumptions Recorded
- **ASSUMPTION (from PRD A1–A8 & Frontend alignment)**:
  - Single active tenant default (`nashik-fpo`) seeded for Nashik pilot, with full multi-tenant `tenantId` isolation enforced on every tenant collection and request context.
  - Self-registered farmers are automatically associated with active organizations when discovering/booking public-eligible centres (or `nashik-fpo` tenant resolved from the target `centreId`, matching Architecture PDF §04: "Resolve target organization from server-owned centre/record mapping").
  - Postponement is permitted within the same `centreId` while booking state is `Waiting` and target slot is `open` and not in the past (server `Asia/Kolkata` date).
