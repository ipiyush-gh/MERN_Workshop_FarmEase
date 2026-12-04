# FarmEase — Database Design (MongoDB)

Derived from PRD §14 (High-Level Data Model), Architecture Diagram §04 (Multi-Tenant Data Isolation), and Frontend types (`src/types/famease.ts`).

## Isolation Architecture
- **Shared database, shared collections, application-enforced logical isolation**.
- **Platform collections** (no `tenantId` predicate on user lookup, controlled via platform repositories):
  - `organizations`
  - `users`
  - `memberships`
  - `staff_assignments`
  - `sessions`
  - `otp_challenges`
- **Tenant collections** (every query/write/aggregation MUST include `tenantId` via `TenantScopedRepository`):
  - `centres`
  - `slots`
  - `bookings` (1:1 unified Booking + Queue Entry/Token per PRD §14 & Frontend `BookingQueueEntry`)
  - `procurements`
  - `payments`
  - `audit_events`
  - `outbox_jobs`

---

## Collections & Schemas

### 1. `organizations` (Platform)
- `id`: String (unique, e.g. `nashik-fpo`)
- `name`: String (required)
- `status`: `'active' | 'inactive'`
- `createdAt`, `updatedAt`: Date
- **Indexes**: `{ id: 1 }` (unique)

### 2. `users` (Platform)
- `id`: String (unique)
- `tenantId`: String (default/primary tenant label context for staff or `'nashik-fpo'` for pilot)
- `name`: String (required)
- `email`: String (required, lowercase, trimmed)
- `phone`: String (required)
- `village`: String (optional)
- `passwordHash`: String (salted `scrypt` hash, `select: false`)
- `role`: `'farmer' | 'officer' | 'admin'`
- `verified`: Boolean (default `false` for farmer self-registration)
- `status`: `'unverified' | 'active' | 'disabled'`
- `assignedCentreId`: String (optional, denormalized convenience synced with `staff_assignments`)
- `assignedCentreLabel`: String (optional)
- `tenantLabel`: String
- `createdAt`, `updatedAt`: Date
- **Indexes**: `{ id: 1 }` (unique), `{ email: 1 }` (unique)

### 3. `memberships` (Platform)
- `id`: String (unique)
- `userId`: String (required)
- `tenantId`: String (required)
- `role`: `'farmer' | 'officer' | 'admin'`
- `status`: `'active' | 'revoked'`
- `provisionedBy`: String
- `createdAt`, `updatedAt`: Date
- **Indexes**: `{ userId: 1, tenantId: 1 }` (unique)

### 4. `staff_assignments` (Platform)
- `id`: String (unique)
- `userId`: String (required)
- `tenantId`: String (required)
- `centreId`: String (required for officers)
- `role`: `'officer' | 'admin'`
- `status`: `'active' | 'revoked'`
- `assignedBy`: String
- `createdAt`, `updatedAt`: Date
- **Indexes**: `{ userId: 1, tenantId: 1, centreId: 1 }` (unique), `{ tenantId: 1, centreId: 1, status: 1 }`

### 5. `sessions` (Platform)
- `id`: String (unique session ID)
- `tokenHash`: String (SHA-256 hash of cookie session token — raw token never stored)
- `csrfToken`: String (random 32-byte hex token)
- `userId`: String (required)
- `tenantId`: String (required)
- `role`: `'farmer' | 'officer' | 'admin'`
- `lastActiveAt`: Date (used for 30-min idle timeout)
- `expiresAt`: Date (TTL index)
- `revokedAt`: Date (null if active)
- **Indexes**: `{ tokenHash: 1 }` (unique), `{ userId: 1 }`, `{ expiresAt: 1 }` (TTL `expireAfterSeconds: 0`)

### 6. `otp_challenges` (Platform)
- `id`: String (unique)
- `email`: String (required, lowercase)
- `userId`: String (required, unverified user ID)
- `codeHash`: String (HMAC/SHA-256 hash of 6-digit OTP; plaintext never stored)
- `expiresAt`: Date (5 min from creation)
- `resendAvailableAt`: Date (60s from creation)
- `attemptsRemaining`: Number (default 5)
- `status`: `'active' | 'consumed' | 'invalidated' | 'expired'`
- **Indexes**: `{ email: 1, status: 1 }`, `{ expiresAt: 1 }` (TTL `expireAfterSeconds: 86400`)

### 7. `centres` (Tenant)
- `id`: String (unique)
- `tenantId`: String (required)
- `code`: String (required, e.g. `NSK`, `PMP`, `YEO`)
- `name`, `nameMr`, `location`, `locationMr`, `crops`, `cropsMr`: String
- `deskPhone`, `operatingHours`, `gateLabel`: String
- `postponeCutoffMinutes`: Number (default 0/policy)
- `active`: Boolean (default `true`)
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, code: 1 }` (unique), `{ tenantId: 1, active: 1 }`

### 8. `slots` (Tenant)
- `id`: String (unique)
- `tenantId`: String (required)
- `centreId`: String (required)
- `dateKey`: String (`YYYY-MM-DD`, Asia/Kolkata)
- `dateLabel`, `dateShortLabel`, `dateShortLabelMr`: String
- `windowLabel`: String (e.g. `09:00 AM – 11:00 AM`)
- `startTimeMinutes`: Number (minutes from 00:00 IST for cutoff/ordering)
- `endTimeMinutes`: Number
- `weighbridge`, `weighbridgeMr`: String
- `capacity`: Number (min 1)
- `bookedCount`: Number (min 0, `<= capacity`)
- `status`: `'open' | 'full' | 'closed'`
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, centreId: 1, dateKey: 1 }`, `{ tenantId: 1, centreId: 1, dateKey: 1, windowLabel: 1, weighbridge: 1 }` (unique)

### 9. `bookings` (Tenant — Booking + Queue Entry / Token)
- `id`: String (unique)
- `tenantId`: String (required)
- `token`: String (globally unique, e.g. `NSK-0312-014`)
- `farmerId`, `farmerName`: String
- `centreId`, `centreName`: String
- `slotId`, `dateKey`, `dateLabel`, `slotWindow`, `gate`: String
- `state`: `'Waiting' | 'Called' | 'In Progress' | 'Completed' | 'Skipped' | 'Superseded'`
- `version`: Number (optimistic concurrency control, starts at `1`)
- `createdAt`, `updatedAt`: String (IST display string matching frontend) + `createdAtIso`, `updatedAtIso`: Date
- `calledAt`, `startedAt`, `completedAt`, `skippedAt`, `skipReason`: String (optional)
- `supersededByToken`, `supersedesToken`: String (optional)
- `procurementId`, `paymentId`: String (optional)
- `idempotencyKey`: String (optional)
- **Indexes**:
  - `{ tenantId: 1, id: 1 }` (unique)
  - `{ token: 1 }` (globally unique)
  - Partial unique index enforcing PRD A2: `{ tenantId: 1, farmerId: 1, centreId: 1, dateKey: 1 }` unique where `state` in `['Waiting', 'Called', 'In Progress']`
  - Partial unique index for idempotency: `{ tenantId: 1, farmerId: 1, idempotencyKey: 1 }` unique where `idempotencyKey` exists
  - Queue query index: `{ tenantId: 1, centreId: 1, dateKey: 1, state: 1, token: 1 }`
  - Farmer history index: `{ tenantId: 1, farmerId: 1, createdAtIso: -1 }`

### 10. `procurements` (Tenant)
- `id`: String (unique)
- `tenantId`: String (required)
- `recordNumber`: String (unique per tenant, e.g. `PRC-2026-8841`)
- `bookingId`: String (unique per tenant — 1:1 with completed booking)
- `token`, `farmerId`, `farmerName`, `centreId`, `centreName`, `dateKey`, `dateLabel`: String
- `commodity`: String (required)
- `quantityQtl`: Number (required, > 0)
- `qualityGrade`: `'FAQ' | 'Grade A' | 'Grade B'`
- `moisturePct`: Number (optional)
- `officerId`, `officerName`, `completedAt`, `notes`: String
- `createdAtIso`: Date
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, bookingId: 1 }` (unique), `{ tenantId: 1, recordNumber: 1 }` (unique), `{ tenantId: 1, centreId: 1, dateKey: 1 }`, `{ tenantId: 1, farmerId: 1 }`

### 11. `payments` (Tenant)
- `id`: String (unique)
- `tenantId`: String (required)
- `procurementId`: String (unique per tenant — 1:1 with procurement)
- `recordNumber`, `token`, `bookingId`, `farmerId`, `farmerName`, `centreId`, `centreName`, `dateKey`, `dateLabel`: String
- `commodity`: String
- `quantityQtl`: Number
- `qualityGrade`: `'FAQ' | 'Grade A' | 'Grade B'`
- `completedBy`: String
- `status`: `'Pending' | 'Paid'`
- `evidenceRef`, `verifiedBy`, `verifiedAt`: String (optional)
- `createdAt`, `updatedAt`: String + `createdAtIso`, `updatedAtIso`: Date
- `version`: Number (optimistic concurrency control, starts at `1`)
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, procurementId: 1 }` (unique), `{ tenantId: 1, centreId: 1, status: 1, dateKey: 1 }`, `{ tenantId: 1, farmerId: 1 }`

### 12. `audit_events` (Tenant — Append-Only)
- `id`: String (unique)
- `tenantId`: String (required)
- `actorId`, `actorName`, `actorRole`: String
- `centreId`: String (optional)
- `action`: String
- `category`: `'Auth' | 'Booking' | 'Queue' | 'Procurement' | 'Payment'`
- `targetId`: String
- `previousState`, `newState`, `reasonOrRef`: String (optional)
- `timestamp`: String (IST display) + `timestampIso`: Date
- `requestId`: String
- `outcome`: `'Success' | 'Rejected'`
- **Indexes**: `{ tenantId: 1, timestampIso: -1 }`, `{ tenantId: 1, category: 1, timestampIso: -1 }`
- **Protection**: No update or delete methods exposed in repository (append-only).

### 13. `outbox_jobs` (Tenant / Platform Outbox)
- `id`: String (unique)
- `eventId`: String (unique deduplication key)
- `tenantId`: String (required, `'platform'` for platform OTP jobs)
- `type`: `'SEND_OTP_EMAIL' | 'ANALYTICS_EVENT' | 'RECONCILIATION_CHECK'`
- `payload`: Object (never contains plaintext password; OTP code encrypted/short-lived only for email dispatch and scrubbed on completion)
- `status`: `'pending' | 'processing' | 'completed' | 'quarantined'`
- `attempts`: Number (default 0)
- `maxAttempts`: Number (default 5)
- `nextRunAt`: Date
- `lockedUntil`: Date
- `lastError`: String
- `createdAt`, `updatedAt`: Date
- **Indexes**: `{ eventId: 1 }` (unique), `{ status: 1, nextRunAt: 1 }`

## Soft Deletion Strategy
- Operational records (`bookings`, `procurements`, `payments`, `audit_events`) are **never hard-deleted or soft-deleted** through ordinary APIs (PRD §15: "no unrestricted delete").
- `users`, `centres`, `staff_assignments`, and `memberships` use lifecycle status flags (`disabled`, `inactive`, `revoked`) to preserve referential integrity for historical procurement and payment records.
