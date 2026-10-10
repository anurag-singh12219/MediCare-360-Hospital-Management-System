# MediCare 360 – Learning Log

## Phase 0: Repository Bootstrap and Tooling

- **What was built:** A pnpm monorepo consisting of `apps/api`, `apps/web`, and `packages/shared`. Configured strict TypeScript project references, Zod-validated environment config, Pino structured logging with correlation request IDs, standard JSON response/error envelopes, `/health` and `/ready` endpoints, Docker Compose with single-node replica set MongoDB and Redis, and automated GitHub Actions CI.
- **Why this architecture:** The legacy codebase had disjointed models, untyped API contracts, and no transaction support. Establishing a shared package for schemas and enums guarantees a single source of truth across frontend and backend. Running MongoDB in replica set mode enables ACID transactions needed for conflict-free slot holds and payment confirmations.
- **Key takeaways:**
  1. MongoDB multi-document transactions strictly require a replica set even on a local development setup.
  2. Isolating the Express `createApp()` factory from `server.ts` allows instantaneous supertest integration tests without port collision or process lifecycle issues.
  3. Pre-establishing UTC <-> Asia/Kolkata timezone helpers prevents temporal bugs before any slot logic is written.

## Phase 1: Authentication, Users and RBAC (Backend)

- **What was built:** A unified, secure identity system replacing Clerk and unrotated JWTs. Built `User`, `Session`, `Patient`, and `AuditLog` Mongoose models, 15-minute access tokens in client memory, 7-day refresh tokens in `httpOnly` secure cookies with rotation, session-family reuse detection that invalidates all compromised sessions, rate limiting on login/forgot-password, generic error responses preventing user enumeration, role-based access control middleware (`requireAuth`, `requireRole`, `requireOwnershipOrRole`), admin staff provisioning with forced initial password changes, Swagger/OpenAPI docs at `/api/docs`, and an idempotent admin seeding script.
- **Why this architecture:** Storing tokens in `localStorage` exposes users to credential theft via XSS. Rotating refresh tokens stored as SHA-256 hashes inside MongoDB combined with session-family tracking ensures that any replayed token immediately triggers automatic revocation of all sessions in that family.
- **Key takeaways:**
  1. Refresh token reuse detection requires grouping sessions by a persistent `family` UUID and invalidating the entire family when a revoked token is presented.
  2. Mongoose `select: false` on `passwordHash` guarantees that sensitive credentials cannot accidentally leak into API JSON responses or application logs.
  3. Generic error messages on login and forgot-password protect against timing and account enumeration attacks.
