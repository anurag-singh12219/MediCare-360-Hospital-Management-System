# MediCare 360 – System Architecture

## 1. System Overview

MediCare 360 is a full-stack Hospital Management System built on the MERN stack with strict TypeScript, pnpm workspaces, Redis, and Socket.IO.

## 2. Monorepo Architecture

```
medicare360/
├── apps/
│   ├── api/          # Express backend (layered: route -> controller -> service -> repository)
│   └── web/          # React 19 + Vite frontend (role-based portals)
├── packages/
│   └── shared/       # Shared Zod schemas, TypeScript types, enums, timezone utilities
└── docs/             # Specs, ADRs, Learning log, Architecture documentation
```

## 3. Backend Layered Design

Every API domain module follows a strict 4-layer architecture:

1. **Routes**: Define HTTP paths, methods, and attach rate limiting & auth middleware.
2. **Controllers (Thin)**: Parse inputs, trigger Zod validation, call services, and return standard `{ success, data, meta }` envelopes. Controllers never touch Mongoose models directly.
3. **Services (Business Rules)**: Core domain logic (e.g., slot generation, state machine transitions, safety check calculations).
4. **Repositories / Models (Data Access)**: Mongoose schemas, queries, and atomic database constraints.

## 4. Key Architectural Patterns

- **Conflict-Free Booking Engine**: Database-enforced partial unique index on `{ doctorId: 1, startAt: 1 }` for active appointment statuses (`HELD`, `BOOKED`, `CHECKED_IN`, `IN_CONSULT`).
- **5-Minute Slot Holds**: Temporary reservations backed by BullMQ delayed expiry jobs.
- **Replica Set MongoDB**: Mandatory single-node replica set (`rs0`) locally and in Docker to support multi-document ACID transactions.
- **Live Queue & ETA**: Real-time Socket.IO events backed by a Redis adapter with rolling-average consultation wait-time calculations.
- **Strict Timezone Handling**: All database instants stored in UTC `Date`; formatted and computed in Indian Standard Time (`Asia/Kolkata`, UTC+05:30) via `@medicare360/shared`.

## 5. Authentication, RBAC & Audit Architecture

- **JWT Storage**: 15-minute access tokens delivered in memory to clients; 7-day refresh tokens delivered exclusively in `httpOnly`, `secure`, `sameSite: "strict"` cookies scoped to `/api/v1/auth`.
- **Session Family Reuse Detection**: Sessions belong to a `family` UUID. When a refresh token is rotated, the old token hash is retained with `revokedAt`. If an attacker replays a previously used token, all active sessions belonging to that `family` are revoked atomically and an alert audit log is dispatched.
- **RBAC Service-Layer Enforcement**: Route-level guards (`requireRole`) filter requests, while service-layer ownership queries ensure that patient users can only ever access their own profile, appointments, and records.
- **Audit Logging**: Asynchronous, non-blocking audit records capture all authentication attempts, privilege escalations, staff creations, and clinical access events without exposing secrets or passwords.
