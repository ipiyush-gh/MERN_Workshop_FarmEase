# FarmEase — Architecture Decision Log

## DEC-001
- **Decision**: Use MongoDB (Replica Set) with Mongoose ODM and shared collections with application-enforced `tenantId` isolation.
- **Why**: PRD §8.4 mandates MERN (`MongoDB, Express, React, Node.js`) and Architecture §04 specifies shared collections with a mandatory tenant-scoped repository layer and ACID transactions for booking, postponement, procurement completion, and durable outbox writes.
- **Alternatives considered**: PostgreSQL (rejected — violates MERN constraint); database-per-tenant (rejected for Pilot MVP due to operational overhead per Architecture §06).
- **Impact**: Requires MongoDB Replica Set in staging/production for multi-document transactions; repository layer must enforce `tenantId` on every query.
- **Date**: 2026-12-04

## DEC-002
- **Decision**: Use MongoDB-backed durable sessions (`HttpOnly`, `SameSite=Lax`, `Secure` in prod) with CSRF token protection instead of JWTs.
- **Why**: PRD §8.4, §12 (NFR-08), and Architecture §06 explicitly specify "Sessions, not JWT", requiring server-side logout invalidation, session rotation on login, and 30-minute idle timeout.
- **Alternatives considered**: Stateless JWT + refresh tokens (rejected — contradicts PRD & Architecture and complicates instant logout/staff revocation).
- **Impact**: Every authenticated request validates `fe_sid` hash against `sessions` collection; state-changing requests validate `X-CSRF-Token`.
- **Date**: 2026-12-04

## DEC-003
- **Decision**: Follow strict PRD password + OTP authentication (`scrypt` salted password hashing + outbox OTP email) rather than the AI Studio frontend's passwordless demo sign-in.
- **Why**: Master Prompt §1 ranks Explicit PRD requirements (#1) and Architecture (#2) above AI Studio frontend demo shortcuts (#3). PRD FR-AUTH-01..03 and NFR-07 require salted adaptive password hashing, OTP verification without returning secrets in API responses, and non-enumerating responses.
- **Alternatives considered**: Passwordless email-only login matching `SignInView.tsx` demo (rejected as insecure for production MVP).
- **Impact**: `POST /api/v1/auth/register` and `POST /api/v1/auth/login` require `password`. OTP codes are sent via the outbox worker (logged to console in dev when `EMAIL_PROVIDER=console`) and never returned in HTTP responses. Existing frontend `src/` files are preserved untouched until frontend-to-backend integration is requested.
- **Date**: 2026-12-04

## DEC-004
- **Decision**: Implement `BookingQueueEntry` as a unified `bookings` collection (1:1 Booking + Queue Entry/Token) rather than two separate collections.
- **Why**: PRD §14 states `Booking 1 -> 1 Queue entry/token` and the existing frontend (`src/types/famease.ts`) models both together in `BookingQueueEntry`. Keeping 1:1 in one document simplifies atomic state transitions and optimistic version locking (`version` field).
- **Alternatives considered**: Separate `bookings` and `queue_entries` collections (adds join overhead with zero MVP benefit).
- **Impact**: Atomic state updates and partial unique index for A2 (`Waiting`/`Called`/`In Progress`) live cleanly on `bookings`.
- **Date**: 2026-12-04

## DEC-005
- **Decision**: Use Node's built-in `crypto.scrypt` for adaptive salted password hashing and `node --test` for test execution, minimizing third-party native binary dependencies.
- **Why**: `crypto.scrypt` is NIST/OWASP-grade memory-hard adaptive hashing built into Node 24 LTS without native C++ compilation issues (`bcrypt`/`argon2` on Windows).
- **Alternatives considered**: `bcryptjs` (slower JS implementation), `argon2` (native addon build risk on Windows).
- **Impact**: Zero native compilation failures; `N=16384, r=8, p=1` with 16-byte random salt and `crypto.timingSafeEqual`.
- **Date**: 2026-12-04

## DEC-006
- **Decision**: Use a clean repository/storage abstraction with Mongoose replica-set transactions in production and an in-memory transactional store adapter for local unit/HTTP integration tests when no `MONGODB_URI` is present.
- **Why**: Local `mongod` is not installed on the current host. Providing an in-memory transactional adapter strictly for test/local verification allows full end-to-end HTTP, concurrency, tenant-isolation, and state-machine verification while keeping Mongoose repositories as the production persistence layer.
- **Alternatives considered**: Mocking services in tests (misses real controller/middleware/repository/transaction logic); requiring external Atlas credentials before testing (blocks local verification).
- **Impact**: All production code uses Mongoose + MongoDB transactions; automated test suite runs deterministically in CI/local environments without external `mongod`.
- **Date**: 2026-12-04

## DEC-007
- **Decision**: Resolve farmer tenant context (`tenantId`) from the server-owned `centreId` during discovery/booking, and from `staff_assignments` / `memberships` for staff.
- **Why**: Matches Architecture §04 ("Resolve target organization from server-owned centre/record mapping. Never trust client headers alone") and supports the PRD's Nashik FPO pilot where farmers browse active centres and hold bookings scoped to the centre's tenant.
- **Alternatives considered**: Requiring a client-supplied `X-Tenant-Id` header (unsafe if trusted alone).
- **Impact**: Cross-tenant ID tampering is rejected (`403` / `404`) at the repository isolation boundary.
- **Date**: 2026-12-04

## Production OTP transport
Use Resend over HTTPS with the outbox event ID as the idempotency key. Use Node fetch so the delivery adapter requires no additional runtime package. Encrypt OTP delivery payloads with a key derived using a dedicated purpose label from the shared OTP secret.
