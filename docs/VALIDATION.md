# FarmEase — Input Validation Rules

All untrusted request inputs (`params`, `query`, `body`) are validated by dedicated validator middleware before controllers execute. Unknown fields are ignored or rejected; strings are trimmed.

## Auth Validators
- `register`:
  - `name`: required string, trimmed, 2–100 chars.
  - `email`: required string, valid email format, lowercased, max 254 chars.
  - `phone`: required string, 10–15 digits after stripping formatting characters (`+`, spaces, `-`).
  - `village`: optional string, trimmed, max 120 chars (defaults to `'Nashik District'`).
  - `password`: required string, 8–128 chars, at least 1 letter and 1 digit.
- `verifyOtp`:
  - `email`: required valid email.
  - `code`: required 6-digit numeric string (`/^\d{6}$/`).
- `resendOtp`:
  - `email`: required valid email.
- `login`:
  - `email`: required valid email.
  - `password`: required non-empty string (1–128 chars).

## Booking & Postponement Validators
- `createBooking`:
  - `centreId`: required non-empty ID string (max 80 chars).
  - `slotId`: required non-empty ID string (max 80 chars).
  - `idempotencyKey`: optional string (max 120 chars, alphanumeric/`-`/`_`).
- `postponeBooking`:
  - `:bookingId`: required ID param.
  - `targetSlotId`: required non-empty ID string.
  - `expectedVersion`: optional positive integer.
  - `idempotencyKey`: optional string (max 120 chars).

## Officer Queue & Procurement Validators
- `queueTransition` (`call`, `start`):
  - `:bookingId`: required ID param.
  - `expectedVersion`: required integer >= 1.
- `skipQueue`:
  - `:bookingId`: required ID param.
  - `expectedVersion`: required integer >= 1.
  - `reason`: required string, trimmed, 3–200 chars; must match an approved skip reason from policy list (`APPROVED_SKIP_REASONS`).
- `completeProcurement`:
  - `:bookingId`: required ID param.
  - `expectedVersion`: required integer >= 1.
  - `commodity`: required non-empty string (2–60 chars).
  - `quantityQtl`: required finite number > 0 and <= 5000 (rounded to 1 decimal place).
  - `qualityGrade`: required enum (`'FAQ' | 'Grade A' | 'Grade B'`).
  - `moisturePct`: optional finite number between 1 and 40.
  - `notes`: optional string, max 500 chars.

## Admin Payment & Query Validators
- `verifyPayment`:
  - `:paymentId`: required ID param.
  - `expectedVersion`: required integer >= 1.
  - `evidenceRef`: required string, trimmed, 4–100 chars matching `/^[A-Za-z0-9\-_/.]{4,100}$/`.
- `listPayments` / `listAuditEvents`:
  - `page`: optional integer >= 1 (default `1`).
  - `limit`: optional integer 1–100 (default `50`).
  - `status`: optional enum (`'ALL' | 'Pending' | 'Paid'`).
  - `category`: optional enum (`'ALL' | 'Auth' | 'Booking' | 'Queue' | 'Procurement' | 'Payment'`).
