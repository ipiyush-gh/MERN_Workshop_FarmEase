# FarmEase — Project Context

## Project Name
FarmEase — Smart Farmer Procurement & Queue Management System (Pilot MVP)

## Project Purpose
Digitize agricultural procurement visits across Nashik FPO centres by linking appointment slot booking, unique queue tokens, officer weighbridge queue operations, procurement completion records, and verified external payment-status tracking (`Pending` -> `Paid`). FarmEase tracks payment status only and does not execute financial transfers.

## Target Users
- **Farmer (`farmer`)**: Self-registers with email OTP verification; discovers active centres and open slots; books visits; postpones eligible `Waiting` bookings; tracks queue, procurement, and payment status.
- **Procurement Officer (`officer`)**: Provisioned by trusted onboarding and scoped to assigned centre(s); manages daily queue (`Call`, `Initiate`, `Skip` with approved reason, `Complete` with procurement data).
- **Tenant Administrator (`admin`)**: Provisioned by trusted onboarding with explicit organization/tenant scope; reviews procurement and payment records; records verified external payment evidence (`Pending` -> `Paid`); reviews scoped audit events.

## Core Modules
1. **Identity & Staff Provisioning**: Farmer registration, email OTP verification, password login, durable sessions, CSRF protection, trusted staff provisioning.
2. **Tenant & Centre Discovery**: Multi-tenant organization registry, active procurement centres, slot inventory and operating policies.
3. **Booking & Slot Capacity**: Authoritative slot reservation, unique token issuance, idempotent booking, atomic postponement (`Superseded` replacement).
4. **Queue Operations**: Officer daily queue views, optimistic version-guarded transitions (`Waiting` -> `Called` -> `In Progress` -> `Completed` / `Skipped`), daily terminal history.
5. **Procurement & Payment Tracking**: Atomic procurement completion + `Pending` payment creation, administrator `Pending` -> `Paid` verification with external UTR/evidence reference.
6. **Audit, Telemetry & Worker**: Immutable audit trail, MongoDB transactional outbox, asynchronous Node.js worker for OTP email delivery, analytics events, and reconciliation checks.

## Technology Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS (existing AI Studio SPA in `src/`).
- **Backend**: Node.js, Express, JavaScript (ESM) modular monolith in `backend/`.
- **Database**: MongoDB (Replica Set required for multi-document ACID transactions & durable outbox) via Mongoose.
- **Testing**: Node.js built-in test runner (`node --test`) + HTTP integration tests.

## Backend Architecture
Node.js + Express modular monolith with strict layered boundaries:
`Routes -> Middlewares (Request ID, Auth Session, Tenant Context, RBAC, Validation, Rate Limit) -> Controllers -> Services (Transactions + Business Rules) -> Mandatory Tenant-Scoped Repositories -> MongoDB + Durable Outbox -> Node.js Worker`.

## Database
Shared MongoDB database and collections with application-enforced logical multi-tenant isolation (`tenantId` required on every tenant-scoped query/write/aggregation). Platform collections (`users`, `organizations`, `memberships`, `staff_assignments`, `sessions`, `otp_challenges`) are isolated from tenant collections (`centres`, `slots`, `bookings`, `procurements`, `payments`, `audit_events`, `outbox_jobs`).

## Authentication Strategy
Durable server-side **Session authentication** (not JWT) backed by MongoDB `sessions`, delivered via `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies, session rotation on login, 30-minute idle timeout, and double-submit/header CSRF protection on mutations. Adaptive salted password hashing via `crypto.scrypt`.

## Authorization Strategy
Server-side deny-by-default RBAC + resource/tenant/centre ownership enforcement. Never trusts client-supplied `userId`, `role`, or `tenantId`. Officers are restricted to assigned `centreId`; farmers are restricted to their own `farmerId`; admins are restricted to their tenant scope (`tenantId`).

## Important Integrations
- **Email Delivery (OTP)**: Durable encrypted outbox with a development console adapter and a production Resend adapter.
- **External Payment Evidence**: Manual human verification outside FarmEase (UTR/bank reference recorded by Tenant Admin).

## Current Implementation Status
- PRD (`public/assets/aistudio/FarmEase_PRD_fe673b68.pdf`) and Architecture (`public/assets/aistudio/FarmEase_SaaS_Architecture_91c48141.pdf`) reviewed.
- `/docs` AI context system complete.
- Phase 1 (P0) backend implemented in `backend/` (Express modular monolith, Mongoose schemas, mandatory tenant-scoped repositories, durable sessions + CSRF, atomic booking/postponement/queue/procurement/payment workflows, outbox worker) and verified with 12/12 automated unit & HTTP integration tests (`DB_DRIVER=memory` mode).
- Frontend SPA in `src/` remains intact on local demo state until frontend-to-backend integration is requested.

## Current Development Phase
Phase 1 — Pilot MVP Backend Foundation & Core Workflows (P0).

## Important Constraints
- MERN stack only; REST APIs; session-based auth (no JWT).
- Local operating timezone: `Asia/Kolkata` (IST).
- No self-service booking cancellation, no payment gateway, no SMS/KYC integration in MVP.
- No cache for authoritative slot capacity or payment status.
- All numeric targets in PRD are pilot targets; no unapproved business rules invented.
