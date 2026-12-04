# FarmEase — Error Handling Contract

## Standard Error Response Format
Every error response returned by `/api/v1/*` uses one consistent JSON envelope:

```json
{
  "success": false,
  "message": "Clear, safe user-facing summary",
  "code": "ERROR_CODE",
  "errors": [
    {
      "field": "fieldName",
      "message": "Field-specific validation message"
    }
  ],
  "requestId": "req-..."
}
```

## Standard Error Codes & HTTP Statuses

| HTTP Status | `code` | Meaning |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Missing/invalid request fields, malformed JSON, invalid parameter format |
| `401` | `UNAUTHORIZED` | Missing, expired, or revoked session cookie; invalid login credentials |
| `403` | `FORBIDDEN` | Authenticated user lacks role, centre assignment, tenant membership, ownership, or valid CSRF token |
| `404` | `NOT_FOUND` | Resource does not exist within caller's authorized tenant/ownership scope |
| `409` | `CONFLICT` | Optimistic version mismatch, invalid state transition, or already verified Paid record |
| `409` | `CAPACITY_EXHAUSTED` | Target slot is full, closed, or past eligibility cutoff |
| `409` | `DUPLICATE_ACTIVE_BOOKING` | Farmer already has an active booking at this centre/date (PRD A2) |
| `410` | `OTP_EXPIRED` | Verification OTP has expired |
| `429` | `RATE_LIMITED` / `RESEND_COOLDOWN` / `OTP_ATTEMPTS_EXCEEDED` | Too many requests or OTP cooldown/attempt limit reached |
| `500` | `INTERNAL_ERROR` | Unexpected server or persistence failure |

## Implementation Rules
- All async route handlers wrap errors via `asyncHandler` and forward to a single centralized `errorHandler` middleware (`backend/src/middlewares/errorHandler.js`).
- Domain errors extend `AppError(statusCode, code, message, errors)`.
- Mongoose `ValidationError`, duplicate-key (`11000`), and JSON `SyntaxError` are normalized into `AppError` responses.
- Stack traces and internal DB messages are logged server-side with `requestId` and **never** returned in `NODE_ENV=production`.
