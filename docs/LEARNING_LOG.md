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

## Phase 2: Hospital Catalogue, Availability & Slot Engine (Backend)

- **What was built:** A complete hospital catalogue system and on-the-fly slot generation engine:
  1. `Department` and `Doctor` models with specialties, qualifications, experience, languages, and pricing.
  2. `AvailabilityRule` and `Leave` models supporting per-day shift windows, break intervals, and full-day/partial-day doctor leaves.
  3. Real-time slot generator (`SlotService`) that dynamically computes slots within a 30-day window, filters past slots and leaves, and caches computed maps in Redis (`doctor:slots:{doctorId}:{date}`) with a 30-second TTL.
  4. Public search and filter APIs with ReDoS defense (`escapeRegex`) and pagination bounded to a maximum of 50 items.
  5. `Package` model for curated health checkup packages.
  6. Clinical directory (`Medicine`, `Interaction`) with search and an automated drug-drug interaction warning checker.
  7. Comprehensive, idempotent catalogue seed script with 8 departments, 30 doctors, 10 packages, 40 medicines, 7 interaction pairs, and 38 local medical visual assets ported to `apps/web/public/seed-images`.
- **Why this architecture:** Persisting millions of unbooked slot documents for every doctor 365 days a year creates massive database bloat and sync issues whenever doctor schedules or leaves change. Dynamically computing slots from shift rules combined with a 30-second Redis cache gives sub-millisecond response times with zero storage overhead.
- **Key takeaways:**
  1. Dates must strictly be resolved in Indian Standard Time (`Asia/Kolkata`, UTC+05:30) using UTC milliseconds offset math; converting dates using naive local browser/server timestamps causes off-by-one weekday calculation errors around midnight.
  2. Unsanitized search inputs in MongoDB regex queries are vulnerable to catastrophic backtracking (ReDoS); escaping regex control characters before creating queries protects against CPU exhaustion.
  3. Capping pagination query parameters gracefully with Zod `.transform((val) => Math.min(val, 50))` prevents resource exhaustion from unbounded client requests.
