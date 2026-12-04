# FarmEase — API Contract

Base path: `/api/v1`

## Standard Response Envelopes

### Success
```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "req-...",
    "refreshedAt": "03 Dec 2026, 10:15 AM IST"
  }
}
```

### Error
```json
{
  "success": false,
  "message": "Human-readable message",
  "code": "VALIDATION_ERROR",
  "errors": [],
  "requestId": "req-..."
}
```

## Authentication & CSRF Rules
- Session cookie: `fe_sid` (`HttpOnly`, `SameSite=Lax`, `Secure` in production, signed/opaque token).
- Mutations (`POST`, `PUT`, `PATCH`, `DELETE`) when authenticated (and login/register when CSRF cookie is issued) validate `X-CSRF-Token` header against the server session/CSRF token. Client obtains CSRF token from `GET /api/v1/auth/csrf` or login response.
- Never pass `userId`, `role`, or `tenantId` from request body to override server identity.

---

## 1. System & Health

### `GET /api/v1/health`
- **Auth**: Public
- **Response (`200`)**: `{ "success": true, "data": { "status": "ok", "db": "connected", "uptimeSec": 120, "timestampIST": "..." } }`

---

## 2. Authentication & Identity

### `GET /api/v1/auth/csrf`
- **Auth**: Public
- **Response (`200`)**: Sets CSRF cookie (`fe_csrf`) and returns `{ "csrfToken": "..." }`.

### `POST /api/v1/auth/register`
- **Auth**: Public (Rate-limited)
- **Request**: `{ "name": "string", "email": "string", "phone": "string", "village": "string?", "password": "string" }`
- **Validation**: `name` (>= 2 chars), valid `email`, `phone` (>= 10 digits), `password` (>= 8 chars). Role is forced to `farmer`.
- **Response (`201`)**: `{ "message": "If eligible, a verification OTP has been dispatched to your email.", "challenge": { "email", "expiresAt", "resendAvailableAt", "attemptsRemaining": 5 } }`
- **Notes**: Duplicate verified email returns generic non-enumerating conflict/guidance or safe response without leaking account existence (FR-AUTH-01). No OTP secret is returned in HTTP responses.

### `POST /api/v1/auth/verify-otp`
- **Auth**: Public (Rate-limited)
- **Request**: `{ "email": "string", "code": "6-digit string" }`
- **Response (`200`)**: Sets `fe_sid` cookie, returns `{ "user": UserAccount, "csrfToken": "..." }`.
- **Errors**: `400 VALIDATION_ERROR`, `410 OTP_EXPIRED`, `429 OTP_ATTEMPTS_EXCEEDED`, `401 INVALID_OTP`.

### `POST /api/v1/auth/resend-otp`
- **Auth**: Public (Rate-limited)
- **Request**: `{ "email": "string" }`
- **Response (`200`)**: Invalidates previous active OTP, creates new 6-digit OTP + outbox job, returns `{ "email", "expiresAt", "resendAvailableAt", "attemptsRemaining": 5 }`.
- **Errors**: `429 RESEND_COOLDOWN` (60s cooldown).

### `POST /api/v1/auth/login`
- **Auth**: Public (Rate-limited by IP + email)
- **Request**: `{ "email": "string", "password": "string" }`
- **Response (`200`)**: Rotates/creates durable session in MongoDB, sets `fe_sid` cookie, returns `{ "user": UserAccount, "csrfToken": "..." }`.
- **Errors**: `401 AUTH_FAILED` (generic message for wrong email/password or unverified/disabled user).

### `POST /api/v1/auth/logout`
- **Auth**: Authenticated (`farmer` | `officer` | `admin`)
- **Response (`200`)**: Revokes server session in MongoDB, clears `fe_sid` cookie, records audit event.

### `GET /api/v1/auth/me`
- **Auth**: Authenticated
- **Response (`200`)**: `{ "user": UserAccount, "csrfToken": "..." }`

---

## 3. Centres & Slots (Discovery)

### `GET /api/v1/centres`
- **Auth**: Authenticated (`farmer`, `officer`, `admin`) or Public-safe active discovery for authenticated farmers
- **Query**: `?tenantId=...` (optional; verified against membership for staff; farmers see active eligible centres)
- **Response (`200`)**: `{ "centres": ProcurementCentre[] }`

### `GET /api/v1/centres/:centreId/slots`
- **Auth**: Authenticated
- **Query**: `?dateKey=YYYY-MM-DD` (optional; defaults to all upcoming open/active date options from server `Asia/Kolkata` date)
- **Response (`200`)**: `{ "centre": ProcurementCentre, "slots": SlotInventory[] }`
- **Errors**: `404 NOT_FOUND` if centre missing/inactive.

---

## 4. Farmer Bookings & Tracking

### `GET /api/v1/bookings/me`
- **Auth**: Authenticated (`farmer`)
- **Query**: `?filter=all|active|completed|archive`
- **Response (`200`)**: `{ "bookings": BookingQueueEntry[], "procurements": ProcurementRecord[], "payments": PaymentRecord[] }`
- **Authorization**: Strictly filtered by `farmerId === req.user.id`.

### `GET /api/v1/bookings/:bookingId`
- **Auth**: Authenticated (`farmer`)
- **Response (`200`)**: `{ "booking": BookingQueueEntry, "procurement": ProcurementRecord | null, "payment": PaymentRecord | null }`
- **Errors**: `404 NOT_FOUND` if not owned by `req.user.id`.

### `POST /api/v1/bookings`
- **Auth**: Authenticated (`farmer`), CSRF required
- **Request**: `{ "centreId": "string", "slotId": "string", "idempotencyKey": "string?" }`
- **Response (`201` new, `200` idempotent replay)**: `{ "booking": BookingQueueEntry, "slot": SlotInventory }`
- **Errors**:
  - `404 NOT_FOUND` (invalid centre or slot)
  - `409 CAPACITY_EXHAUSTED` (slot closed/full/past)
  - `409 DUPLICATE_ACTIVE_BOOKING` (PRD A2: farmer already has `Waiting`/`Called`/`In Progress` booking at same centre & date)

### `POST /api/v1/bookings/:bookingId/postpone`
- **Auth**: Authenticated (`farmer`, owner only), CSRF required
- **Request**: `{ "targetSlotId": "string", "expectedVersion": number?, "idempotencyKey": "string?" }`
- **Response (`200`)**: `{ "replacementBooking": BookingQueueEntry, "supersededBooking": BookingQueueEntry }`
- **Errors**:
  - `400 VALIDATION_ERROR` (same slot, past slot)
  - `404 NOT_FOUND` (not owned or target slot missing)
  - `409 CONFLICT` (source no longer `Waiting`, version mismatch, or target date already has active booking)
  - `409 CAPACITY_EXHAUSTED` (target slot full; original remains valid)

---

## 5. Officer Queue Operations

All endpoints require `role === 'officer'` and enforce `entry.centreId === req.auth.assignedCentreId` and `entry.tenantId === req.auth.tenantId`.

### `GET /api/v1/officer/queue`
- **Auth**: Authenticated (`officer`)
- **Query**: `?dateKey=YYYY-MM-DD` (defaults to current `Asia/Kolkata` date)
- **Response (`200`)**: `{ "centre": ProcurementCentre, "dateKey": "YYYY-MM-DD", "entries": BookingQueueEntry[], "procurements": ProcurementRecord[] }`

### `POST /api/v1/officer/queue/:bookingId/call`
- **Auth**: Authenticated (`officer`), CSRF required
- **Request**: `{ "expectedVersion": number }`
- **Response (`200`)**: `{ "entry": BookingQueueEntry }` (`Waiting` -> `Called`)
- **Errors**: `403 FORBIDDEN` (wrong centre), `409 CONFLICT` (version mismatch or invalid state).

### `POST /api/v1/officer/queue/:bookingId/start`
- **Auth**: Authenticated (`officer`), CSRF required
- **Request**: `{ "expectedVersion": number }`
- **Response (`200`)**: `{ "entry": BookingQueueEntry }` (`Called` -> `In Progress`)
- **Errors**: `403 FORBIDDEN`, `409 CONFLICT`.

### `POST /api/v1/officer/queue/:bookingId/skip`
- **Auth**: Authenticated (`officer`), CSRF required
- **Request**: `{ "expectedVersion": number, "reason": "string" }`
- **Validation**: `reason` must be a non-empty approved skip reason.
- **Response (`200`)**: `{ "entry": BookingQueueEntry }` (`Waiting` or `Called` -> `Skipped`)
- **Errors**: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 CONFLICT`.

### `POST /api/v1/officer/queue/:bookingId/complete`
- **Auth**: Authenticated (`officer`), CSRF required
- **Request**: `{ "expectedVersion": number, "commodity": "string", "quantityQtl": number, "qualityGrade": "FAQ" | "Grade A" | "Grade B", "moisturePct": number?, "notes": "string?" }`
- **Response (`201`)**: `{ "entry": BookingQueueEntry, "procurement": ProcurementRecord, "payment": PaymentRecord }`
- **Errors**: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 CONFLICT`.

---

## 6. Procurement & Admin Payment Verification

### `GET /api/v1/procurements`
- **Auth**: Authenticated (`farmer`, `officer`, `admin`)
- **Response (`200`)**: `{ "procurements": ProcurementRecord[] }` (scoped to own records for farmer, assigned centre for officer, tenant scope for admin).

### `GET /api/v1/admin/payments`
- **Auth**: Authenticated (`admin`), tenant-scoped
- **Query**: `?centreId=ALL|...&status=ALL|Pending|Paid&date=...|page=1&limit=50`
- **Response (`200`)**: `{ "payments": PaymentRecord[], "summary": { "pendingCount": number, "verifiedPaidTodayCount": number, "recordedVolumeToday": number }, "pagination": { "page": number, "limit": number, "total": number } }`

### `POST /api/v1/admin/payments/:paymentId/verify`
- **Auth**: Authenticated (`admin`), tenant-scoped, CSRF required
- **Request**: `{ "expectedVersion": number, "evidenceRef": "string" }`
- **Validation**: `evidenceRef` trimmed >= 4 chars (alphanumeric/dash/slash UTR format).
- **Response (`200`)**: `{ "payment": PaymentRecord }`
- **Behavior**: Idempotent if already `Paid` with identical `evidenceRef`; `409 CONFLICT` if already `Paid` with different `evidenceRef` or version mismatch.

### `GET /api/v1/admin/audit-events`
- **Auth**: Authenticated (`admin`), tenant-scoped
- **Query**: `?category=ALL|Auth|Booking|Queue|Procurement|Payment&page=1&limit=50`
- **Response (`200`)**: `{ "auditEvents": AuditEvent[], "pagination": { "page": number, "limit": number, "total": number } }`

---

## 7. Operations / Trusted Provisioning (Protected Control-Plane)

### `POST /api/v1/ops/staff` (Requires `X-Ops-Secret` or trusted provisioning script)
- Provisions `officer` / `admin` user + `Membership` + `StaffAssignment` (for officers), audited with actor & assignment.

### `POST /api/v1/ops/slots` (Requires `X-Ops-Secret` or `admin` with slot provisioning permission)
- Creates/updates slot inventory; enforces `capacity >= bookedCount` and rejects overlapping windows for same centre/date/weighbridge.
