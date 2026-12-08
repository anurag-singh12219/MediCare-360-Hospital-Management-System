# Changelog

All notable changes to MediCare 360 are documented in this file.
The project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-10-12

### Milestone Release: Production-Hardened Hospital Management System

MediCare 360 v1.0.0 delivers a full-stack, production-hardened hospital management platform ready for cloud deployment and clinical workflows.

### Added

- **Production Hardening & OWASP Compliance**:
  - Route-group tiered rate limiting across auth, booking holds, payments, AI triage, and general API surface.
  - Pino log sanitization redacting passwords, tokens, cookies, auth headers, PAN, Aadhaar, and CVVs (DPDP Act 2023).
  - Prometheus `/metrics` scraping endpoint with custom hospital telemetry and high-resolution latency histograms.
  - Deep database and Redis readiness health checks (`/health` and `/ready`).
  - Automated `autocannon` load testing suite verifying 1,920+ req/sec throughput under 50 concurrent client connections with 0 errors.
  - One-click demo provisioning script (`pnpm seed:demo`) generating 4 test credentials (`ADMIN`, `DOCTOR`, `RECEPTIONIST`, `PATIENT`).
  - Unprivileged user execution (`USER node`) in Docker and custom Nginx SPA reverse proxy configuration.
  - Complete documentation suite: `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/API.md`, Postman collection (`docs/medicare360.postman_collection.json`), and ADR 0012.

- **IPD Bed Management & WebRTC Teleconsultation**:
  - Atomic compare-and-swap inpatient bed admissions preventing double-allocation race conditions.
  - Ward transfer lifecycle with automatic tax invoice generation (18% GST) and PDFKit discharge summary streaming.
  - Real-time visual ward board synchronized over Socket.IO.
  - Secure peer-to-peer WebRTC teleconsultation video rooms with access gating and in-call clinical charting.

- **Analytics Dashboard & AI Emergency Triage**:
  - Executive KPI aggregation pipelines with 60-second Redis caching and CSV export streaming.
  - Multi-factor no-show risk heuristic scoring model.
  - Conversational AI symptom intake wizard with deterministic 38-pattern regex emergency red-flag bypass.

- **Staff & Clinical Portals**:
  - Doctor Workspace with queue management, vitals entry, ICD-10 diagnosis, and prescription authoring.
  - Reception Desk with walk-in appointment booking and token generation.
  - Admin Dashboard with department and staff governance.

- **Real-Time OPD Queue & Notifications**:
  - Multi-counter token display, big-screen lobby presentation kiosk, and BullMQ worker notifications.

- **Clinical EMR & Drug Safety Engine**:
  - Clinical encounters, digital prescriptions, drug-drug interaction checker, allergy contraindication alerts, and DPDP-compliant consent ledger.

- **Invoicing & Billing Engine**:
  - Sequential tax invoice generation, late payment race resolution, and PDFKit streaming invoices.

- **Appointment Scheduling & Distributed Locks**:
  - Conflict-free slot holding via Redis distributed locks with 5-minute TTL and atomic state machine transitions.

- **Doctor Directory & Slot Engine**:
  - Dynamic slot generator supporting recurring schedules, buffer intervals, and leaves.

- **Authentication & RBAC**:
  - Argon2/Bcrypt password hashing, short-lived JWTs, rotating single-use Redis refresh tokens, and multi-role RBAC.

- **Monorepo Foundation & Shared Schemas**:
  - PNPM monorepo with `@medicare360/shared`, `@medicare360/api`, and `@medicare360/web`.

### Changed

- Frontend route pages converted to `React.lazy` with `<Suspense>` fallback, shrinking main bundle by 66% (1,148 kB down to 391 kB).
- Vite Rollup configuration optimized with dedicated vendor chunks (`vendor`, `query`, `icons`, `charts`).
