# FarmEase — Security Specification

## Authentication & Password Storage
- **Adaptive Salted Password Hashing**: `crypto.scrypt` (`N=16384, r=8, p=1`, 64-byte derived key, random 16-byte salt per user) verified with `crypto.timingSafeEqual`. `passwordHash` is excluded (`select: false`) from all default queries and never serialized in API responses or logs.
- **OTP Verification**: 6-digit OTPs are generated with `crypto.randomInt(100000, 1000000)` and stored as SHA-256 HMAC hashes (`OTP_HMAC_SECRET`), never plaintext in DB. Never returned in HTTP responses. Max 5 failed verification attempts per challenge; 5-minute TTL; 60-second resend cooldown; resend invalidates prior active challenges.

## Session & CSRF Controls
- **OTP delivery**: The worker decrypts AES-256-GCM delivery payloads immediately before sending. The payload is bound to the recipient, discarded after expiry, and scrubbed on completion. A single conditional update consumes each valid challenge within the same transaction that creates the session.
- **MongoDB Durable Sessions**: Session cookie `fe_sid` carries a 32-byte cryptographically random opaque token; only its SHA-256 hash is persisted in `sessions`.
- **Cookie Flags**: `HttpOnly: true`, `SameSite: 'lax'`, `Secure: true` in production (`NODE_ENV === 'production'`), `Path: '/'`.
- **Session Lifecycle**: New session created on login/verification (prevents session fixation); `lastActiveAt` updated on activity; **30-minute idle timeout** (`SESSION_IDLE_MS=1800000`) and 12-hour absolute max lifetime; server-side revocation on logout (`revokedAt` set), rejecting any cookie replay.
- **CSRF Protection**: Double-submit/session-bound `X-CSRF-Token` header verified on state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) for authenticated endpoints using constant-time comparison.

## Authorization & Multi-Tenant Isolation
- **Deny by Default**: Every `/api/v1` route except `/health` and public `/auth/*` requires valid authenticated session middleware.
- **No Client-Trusted Identity**: `userId`, `role`, `tenantId`, and `assignedCentreId` are always derived from the verified server session and platform `memberships`/`staff_assignments`, never from request body or client headers alone.
- **Object-Level & Centre-Level Authorization**:
  - Farmer mutations/reads enforce `record.farmerId === req.auth.userId`.
  - Officer queue/procurement actions enforce `record.centreId === req.auth.assignedCentreId` and active `StaffAssignment`.
  - Mandatory `TenantScopedRepository` enforces `tenantId` predicate on every query/update/aggregation and fails closed if `tenantId` is missing.

## Network, Headers & Input Hardening
- **Security Headers**: `helmet()` configured with safe defaults (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `HSTS` in production, `X-Powered-By` disabled).
- **CORS**: Explicit origin allowlist (`CORS_ORIGIN`) with `credentials: true`.
- **Rate Limiting**:
  - Coarse API IP rate limit.
  - Strict auth/OTP throttling on `/auth/login`, `/auth/register`, `/auth/verify-otp`, `/auth/resend-otp` by IP + normalized email.
- **Injection & Mass Assignment Prevention**:
  - Strict schema validation (`express` JSON limit `100kb`) stripping unknown fields.
  - NoSQL operator sanitization (`$`, `.` key rejection on untrusted inputs).
- **Error & Log Redaction**: Production errors never expose stack traces or DB internals. Logger redacts `password`, `passwordHash`, `otp`, `code`, `cookie`, `token`, `csrfToken`, `authorization`, and secret env values.
