# MediCare 360 – Learning Log

## Phase 0: Repository Bootstrap and Tooling

- **What was built:** A pnpm monorepo consisting of `apps/api`, `apps/web`, and `packages/shared`. Configured strict TypeScript project references, Zod-validated environment config, Pino structured logging with correlation request IDs, standard JSON response/error envelopes, `/health` and `/ready` endpoints, Docker Compose with single-node replica set MongoDB and Redis, and automated GitHub Actions CI.
- **Why this architecture:** The legacy codebase had disjointed models, untyped API contracts, and no transaction support. Establishing a shared package for schemas and enums guarantees a single source of truth across frontend and backend. Running MongoDB in replica set mode enables ACID transactions needed for conflict-free slot holds and payment confirmations.
- **Key takeaways:**
  1. MongoDB multi-document transactions strictly require a replica set even on a local development setup.
  2. Isolating the Express `createApp()` factory from `server.ts` allows instantaneous supertest integration tests without port collision or process lifecycle issues.
  3. Pre-establishing UTC <-> Asia/Kolkata timezone helpers prevents temporal bugs before any slot logic is written.
