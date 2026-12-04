# FarmEase — Business Rules

All business rules are enforced in the backend service/repository layer. Frontend validation is advisory only.

- **BR-001 (Verified Farmer Access)**: Unverified farmer accounts cannot authenticate into protected routes or book slots. Email OTP verification is mandatory (5-minute validity, max 5 attempts per code, 60-second resend cooldown; resend invalidates prior active OTP).
- **BR-002 (Trusted Staff Provisioning)**: Self-registration always assigns `role = 'farmer'`. Officer and Tenant Admin accounts/assignments can only be created via trusted operations onboarding, and disabled/revoked staff lose access immediately.
- **BR-003 (Tenant & Centre Isolation)**:
  - Farmers can view active eligible centres/slots and read/postpone only their own bookings (`farmerId === currentUser.id`).
  - Officers can read/manage queue entries and create procurements **only** for their assigned `centreId` within their `tenantId`.
  - Administrators can read procurements/payments/audit events and verify payments **only** within their approved `tenantId` scope.
- **BR-004 (Authoritative Slot Capacity)**: Slot capacity is checked and decremented/incremented atomically at commit time (`bookedCount < capacity` and `status === 'open'`). When `bookedCount === capacity`, slot `status` transitions to `'full'`; when capacity is released via postponement, `status` transitions back to `'open'` (unless `'closed'`). Operations cannot reduce slot capacity below committed `bookedCount`.
- **BR-005 (One Active Booking Rule — PRD A2)**: A farmer may hold at most one active booking (`Waiting`, `Called`, or `In Progress`) per `centreId` and `dateKey`. Duplicate attempts are rejected unless matching an existing `idempotencyKey` for the same farmer, which replays the original committed booking and token.
- **BR-006 (Unique Token & Atomic Postponement — PRD A3)**:
  - Every committed booking gets a globally unique `token` (`<CENTRE_CODE>-<DDMM>-<SEQ>`) and starts in `Waiting` state (`version = 1`).
  - Only own bookings in `Waiting` state may be postponed, and only to a different `open` slot at the same `centreId` that does not violate BR-005 on the target date or violate centre cutoff policy.
  - Postponement atomically creates the replacement `Waiting` booking with a new token, marks the source booking `Superseded` (linking `supersededByToken` / `supersedesToken`), releases 1 capacity unit on source slot, and reserves 1 capacity unit on target slot. If target fails, source remains unchanged.
- **BR-007 (Queue State Machine & Optimistic Concurrency)**:
  - Valid transitions:
    - `Waiting` -> `Called` (Officer only, `expectedVersion` must match)
    - `Waiting` -> `Superseded` (Farmer postponement only)
    - `Waiting` or `Called` -> `Skipped` (Officer only, `expectedVersion` must match, approved skip reason required)
    - `Called` -> `In Progress` (Officer only, `expectedVersion` must match)
    - `In Progress` -> `Completed` (Officer only, `expectedVersion` must match, valid procurement fields required)
  - `Completed`, `Skipped`, and `Superseded` are terminal in MVP; no ordinary queue actions or self-service cancellations are permitted.
- **BR-008 (Atomic Procurement Completion & Payment Creation)**: Completing an `In Progress` queue entry atomically marks the queue entry `Completed`, creates exactly one `ProcurementRecord` (`PRC-YYYY-NNNN`), and creates exactly one linked `PaymentRecord` in `Pending` status. Failure of any write aborts the transaction.
- **BR-009 (Payment Tracking & Terminal Paid State)**: FarmEase tracks payment verification status only and executes no bank transfers. Only an authorized `admin` in the same `tenantId` may transition a `Pending` payment to `Paid` with a valid external `evidenceRef` and matching `expectedVersion`. Identical `(paymentId, evidenceRef)` replays are idempotent; conflicting updates or reversals from `Paid` are rejected (`409 CONFLICT`).
- **BR-010 (Asia/Kolkata Timezone & Immutable Audit)**: All operational `dateKey` eligibility and display timestamps use `Asia/Kolkata` (IST). All sensitive auth, booking, queue, procurement, and payment actions (including rejected authorization/conflict attempts where appropriate) append an immutable `AuditEvent` without secrets or OTPs.
