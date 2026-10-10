# ADR 0001: Monorepo Structure with pnpm Workspaces

## Status

Accepted

## Context

The legacy application was fragmented into three separate repositories/folders (`frontend`, `admin`, `backend`) with disjointed models, duplicate schemas (`Appointment` vs `ServiceAppointment`), untyped HTTP calls, and no shared contracts.
To build a production-grade, maintainable Hospital Management System with strict types across both API and Web surfaces, we need a single source of truth for schemas, validation, and types.

## Decision

We chose a **pnpm monorepo** with strict TypeScript project references containing:

- `apps/api`: Express 4 backend with layered architecture (route -> controller -> service -> repository).
- `apps/web`: React 19 + Vite frontend hosting role-based portals (Patient, Doctor, Receptionist, Admin).
- `packages/shared`: Shared Zod validation schemas, TypeScript types, domain enums, and timezone date utilities.

## Consequences

### Positive

- Strict compile-time and runtime type safety between client and server via shared Zod schemas.
- Single command builds, typechecks, tests, and lints all packages.
- Zero duplication of domain models and status enums.
- Fast dependency resolution and disk efficiency via pnpm symlinked store.

### Negative / Tradeoffs

- Requires tooling configuration (project references, exports mapping, workspace protocols).
- Docker builds require copying workspace files and workspace-aware multi-stage builds.
