# FarmEase — Architecture Overview

Derived from `public/assets/aistudio/FarmEase_SaaS_Architecture_91c48141.pdf` (Pages 01–06).

## System Topology
- **Frontend**: React SPA (Farmer, Officer, Tenant Admin portals) communicating via same-origin HTTPS REST (`/api/v1/*`) using session cookies and `X-CSRF-Token` header on mutations.
- **Backend**: Node.js + Express **Modular Monolith** (`backend/src/`). Business modules share a single MongoDB ACID transaction boundary.
- **Database**: MongoDB Replica Set (primary reads for critical booking/queue/payment status; durable outbox collection in same transaction).
- **Async Worker**: Standalone Node.js worker (`backend/src/jobs/worker.js` + polling runner) that atomically leases committed `outbox_jobs`, dispatches OTP emails, records deduplicated analytics events, and runs integrity reconciliation with bounded retries and quarantine.
- **No Caching on Authoritative State**: Slot capacity, queue transitions, and payment status are never served from a stale cache.

## Request Pipeline
```text
Client (React SPA)
   ↓
[1] Edge / Security Middleware (Helmet, CORS, Request ID, JSON body limit, Cookie parser, Rate limiter)
   ↓
[2] Identity Middleware (Session lookup in MongoDB; verify user active & verified; enforce 30-min idle timeout)
   ↓
[3] CSRF Middleware (Verify X-CSRF-Token against session CSRF secret on POST/PUT/PATCH/DELETE)
   ↓
[4] Tenant Context & Authorization Middleware (Resolve tenantId from server-owned centre/record or staff membership; check role, centre assignment, and ownership)
   ↓
[5] Input Validator (Validate params/query/body schema & types)
   ↓
[6] Controller (Parse validated DTO, call Service, return standard HTTP status & JSON envelope)
   ↓
[7] Service (Enforce business rules, state machines, optimistic concurrency, MongoDB transaction boundary + durable outbox + audit)
   ↓
[8] Mandatory Tenant-Scoped Repository Layer (Enforce tenantId & centreId/farmerId predicates on every read/write/aggregation)
   ↓
MongoDB Replica Set
```

## Domain Modules (`backend/src/`)
1. **Auth & Staff (`auth`)**: Registration, OTP challenge/verification, password login, session lifecycle, CSRF endpoint, trusted staff provisioning.
2. **Centres & Slots (`centres`)**: Active centre discovery, date-filtered slot inventory, operations slot provisioning.
3. **Bookings (`bookings`)**: Atomic capacity reservation, idempotent booking, unique token generation, atomic postponement (`Superseded` -> new `Waiting`), farmer read views.
4. **Queue Operations (`queue`)**: Officer daily queue & terminal history, version-guarded `call`, `start`, `skip`, `complete`.
5. **Procurement & Payments (`procurements`, `payments`)**: Linked procurement + `Pending` payment creation on completion; Admin filtered view, `Pending -> Paid` verification with evidence ref, idempotent replay, audit trail retrieval.
6. **Audit & Outbox (`audit`, `outbox`)**: Immutable `AuditEvent` writes inside transactions; `OutboxJob` transactional dispatch and Node.js worker processing.

## Multi-Tenant Isolation Model
- **Shared Collections, Logical Isolation**: Every tenant document stores `tenantId`.
- **Platform Collections** (`users`, `organizations`, `memberships`, `staff_assignments`, `sessions`, `otp_challenges`) are accessed only through restricted platform repositories.
- **Tenant Collections** (`centres`, `slots`, `bookings`, `procurements`, `payments`, `audit_events`, `outbox_jobs`) are accessed **only** through `TenantScopedRepository` helpers that require a validated `TenantContext` (`{ tenantId, actorId, role, assignedCentreId }`) and throw immediately if `tenantId` is missing.
- **Cross-Tenant Link Guard**: Every linked write verifies all referenced documents (`centre`, `slot`, `booking`, `procurement`, `payment`) share the exact same `tenantId`.

## Asynchronous Outbox Flow
```text
MongoDB Transaction (Business Write + AuditEvent + OutboxJob[status=pending])
   ↓ (after commit)
Node.js Worker (atomic findOneAndUpdate lease: pending -> processing)
   ├─ OTP Email Job -> Email Adapter (development console / Resend)
   ├─ Domain Event -> Telemetry Sink (pseudonymous funnel event, no PII)
   └─ Reconciliation -> Integrity Verification (Booking <-> Procurement <-> Payment links)
   ↓ (on failure: exponential backoff up to maxAttempts, then status=quarantined)
```
