# FarmEase Backend

Production-oriented MERN (Node.js + Express + MongoDB) modular monolith backend for the **FarmEase** Smart Farmer Procurement & Queue Management System.

## Tech Stack
- **Runtime**: Node.js >= 20 (ESM)
- **Framework**: Express 4
- **Database**: MongoDB Replica Set via Mongoose 8 (with `DB_DRIVER=memory` transactional adapter for local/CI tests)
- **Security**: MongoDB-backed `HttpOnly` SameSite sessions, CSRF protection, `crypto.scrypt` adaptive salted password hashing, `helmet`, `cors`, `express-rate-limit`

## Prerequisites
- Node.js >= 20
- MongoDB Replica Set (for production/staging ACID transactions)

## Installation & Environment Setup
1. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Copy `.env.example` to `.env` and configure `MONGODB_URI`, `SESSION_SECRET`, `OTP_HMAC_SECRET`, and `OPS_PROVISIONING_SECRET` (or set `DB_DRIVER=memory` for local in-memory mode).

## Running Locally
- Seed MongoDB with Nashik FPO pilot data:
  ```bash
  npm run seed
  ```
- Start API server (with watch mode):
  ```bash
  npm run dev
  ```
- Start standalone durable outbox worker (when `RUN_EMBEDDED_WORKER=false`):
  ```bash
  npm run worker
  ```

For production OTP delivery, set `EMAIL_PROVIDER=resend`, `EMAIL_FROM` to an address on a verified sending domain, and `RESEND_API_KEY`. Run either the embedded worker or a standalone worker with the same OTP secret as the API.

## Testing
```bash
npm test
```
Runs unit and HTTP integration tests (`node --test`).

## Documentation & Architecture Context
See the root `/docs` directory:
- [CONTEXT.md](../docs/CONTEXT.md)
- [REQUIREMENTS.md](../docs/REQUIREMENTS.md)
- [ARCHITECTURE.md](../docs/ARCHITECTURE.md)
- [API_CONTRACT.md](../docs/API_CONTRACT.md)
- [DATABASE.md](../docs/DATABASE.md)
- [SECURITY.md](../docs/SECURITY.md)
- [DEPLOYMENT.md](../docs/DEPLOYMENT.md)

## Project Structure
```text
backend/
├── src/
│   ├── config/         # env, logger, database connection
│   ├── constants/      # roles, queue/payment enums, skip reasons
│   ├── controllers/    # HTTP request/response handlers
│   ├── integrations/   # OTP email adapter
│   ├── jobs/           # Durable outbox worker & poller
│   ├── middlewares/    # session auth, CSRF, RBAC, rate limit, error handling
│   ├── models/         # Mongoose schemas & public projections
│   ├── repositories/   # Mandatory tenant-scoped repositories + tx manager
│   ├── routes/         # Express v1 routers
│   ├── scripts/        # Pilot dataset seed script
│   ├── services/       # Business rules & ACID transaction orchestration
│   ├── utils/          # AppError, crypto, IST time, sanitizer, response
│   ├── validators/     # Input schema & rule validation
│   ├── app.js          # Express app assembly
│   └── server.js       # HTTP server entrypoint
└── tests/
    ├── fixtures/
    ├── integration/
    └── unit/
```
