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

## 6. Hospital Catalogue, Availability & Slot Engine Architecture

- **Dynamic On-The-Fly Slot Generation**: Rather than storing millions of static empty slot documents in MongoDB, slots are computed dynamically for any requested date within a 30-day window from `AvailabilityRule` shifts.
- **Leave & Break Filtering**: Approved full-day and partial-day doctor `Leave` periods and break intervals are subtracted from the availability timeline. Past time slots on the current day are automatically marked unavailable.
- **Timezone Boundary Handling**: All weekday conversions and day ranges are calculated in Indian Standard Time (`Asia/Kolkata`, UTC+05:30) using `@medicare360/shared` to eliminate midnight UTC boundary bugs.
- **Redis Multi-Tier Caching**: Computed slot maps are cached under `doctor:slots:{doctorId}:{date}` with a 30-second TTL for sub-millisecond read latency, with an in-memory fallback when Redis is offline. Cache keys are proactively invalidated on schedule or leave mutations.
- **Bounded Queries & ReDoS Defense**: Text search inputs are strictly sanitized with `escapeRegex`, protecting the API from catastrophic regex backtracking. All catalogue endpoints enforce pagination limits clamped to a maximum of 50 items.
- **Clinical Directory & Drug Interactions**: 40+ common medicines categorized across therapeutic classes with automated drug-drug interaction warning engine (`Interaction` model with severity flags).

## 7. Conflict-Free Booking Engine & Payment Infrastructure

- **Partial Unique Index Guarantees**: Outpatient appointments use a MongoDB partial unique index on `{ doctorId: 1, startAt: 1 }` scoped to active statuses (`HELD`, `BOOKED`, `CHECKED_IN`, `IN_CONSULT`). This guarantees zero double-booking at the database engine level, rejecting concurrent race conditions with HTTP 409 Conflict.
- **5-Minute Atomic Holds**: Pre-booking reserves a slot under status `HELD` with `holdExpiresAt = now + 5m`. A background `HoldExpiryService` periodically releases expired holds back into availability and triggers waitlist notifications.
- **Deterministic State Machine**: Strict transitions govern the appointment lifecycle: `HELD -> BOOKED -> CHECKED_IN -> IN_CONSULT -> COMPLETED`, with terminal states `CANCELLED`, `NO_SHOW`, and `EXPIRED`. Invalid transitions throw HTTP 400 Bad Request.
- **Idempotent Razorpay Webhooks**: Webhook payloads are verified via HMAC SHA256 signatures (`x-razorpay-signature`) against `RAZORPAY_WEBHOOK_SECRET`. Processed webhook IDs are tracked in a `ProcessedWebhook` collection to prevent duplicate captures or replay attacks.
- **Automated Tiered Cancellation Policy**:
  - `> 24 hours` prior to appointment: 100% refund.
  - `2 - 24 hours` prior: 50% refund.
  - `< 2 hours` prior or post-appointment: 0% refund.
    Integrated with `PaymentGatewayService.refundPayment` to execute automated payment refunds.

## 8. Billing, Invoices & Sequential Counter Architecture

- **Atomic Gap-Free Sequential Numbering**: Using MongoDB atomic `findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { upsert: true, new: true })` on a dedicated `Counter` collection guarantees strict, gap-free uniqueness (`INV-YYYY-XXXXX`) even under parallel high-concurrency requests.
- **Automated Invoice Generation**: When an appointment is confirmed online or walk-in, an `Invoice` is atomically generated with line items (consultation fee, packages), subtotal, GST/tax calculations, and linked to the `Payment` ledger.
- **Late Payment Race Resolution**: When payment captures for an appointment whose hold expired:
  - If the slot is still unreserved: reactivates appointment to `BOOKED` and issues invoice.
  - If the slot was already re-booked by another patient: immediately triggers 100% gateway refund, transitioning payment to `REFUNDED` with audit note.
- **Server-Side PDF Streaming**: `InvoicePdfService` leverages PDFKit and QRCode to stream verifiable medical receipts in-memory without filesystem writes.
- **Ownership Access Control**: Strict role and patient ID verification prevents unauthorized users from inspecting or downloading other patients' bills.

## 9. Clinical Safety Engine, Digital Prescriptions & Consent-Gated Access

- **Doctor Consultation Workflow**:
  - Encounters are initialized upon consultation start (`POST /encounters/start`), moving the appointment to `IN_CONSULT`.
  - Captures vital signs (BP, pulse, temperature, SpO2, weight), clinical complaints, multi-diagnosis arrays, and follow-up dates.
  - Completing the encounter automatically transitions the appointment to `COMPLETED`.
- **Multi-Tier Prescription Safety Engine**:
  - Evaluates every prescribed medication against three clinical safety layers before saving:
    1. _Allergy Cross-Check_: Compares patient allergies against drug name, generic name, and drug class (e.g. penicillin vs amoxicillin).
    2. _Duplicate Drug Class_: Flags when multiple medications belong to the same pharmacological class (e.g. 2 NSAIDs).
    3. _Drug-Drug Interactions_: Cross-references pairwise drug classes with the `Interaction` matrix, detecting hazardous combinations (e.g. Beta-Blockers + CCBs).
  - Safety warnings default to blocking prescription creation (`400 Bad Request` with `SAFETY_WARNINGS_DETECTED`) unless the doctor explicitly provides `overrideAcknowledged: true` with an audited reason.
- **Cryptographic Prescription Verification**:
  - Prescriptions are signed with a deterministic SHA-256 hash and printed with a QR code.
  - The public verification route (`GET /api/v1/verify/prescription/:hash`) confirms validity, doctor name, and issue date without exposing sensitive patient health details or medications (DPDP Act compliant).
- **Consent-Gated Patient Timeline**:
  - Unified timeline aggregates appointments, encounters, prescriptions, and medical records in reverse chronological order.
  - Dual-gate doctor access control: Doctors can only inspect a patient's timeline if they have an active/historical appointment relationship OR a valid, unexpired, and unrevoked `Consent` grant.
  - Every timeline read and consent access writes an immutable audit record to `AuditLog`.

## 10. Live OPD Queue, Real-Time Layer & Event-Driven Notifications

- **Live OPD Queue Engine**:
  - Atomic, collision-free token generation (`QueueService.checkIn`) using `CounterService.getNextSequence("queue_${doctorId}_${date}")` backed by compound unique index `{ doctorId: 1, date: 1, tokenNumber: 1 }`.
  - State machine lifecycle: `WAITING` -> `CALLED` -> `IN_CONSULTATION` -> `COMPLETED` (with `SKIPPED` -> `RECALLED` branches).
  - Dynamic rolling average wait time calculation using the last 20 completed consultations for the doctor on that day (`mean(finishedAt - startedAt)`), falling back to doctor slot duration.
  - Privacy-preserving public queue status endpoint (`GET /api/v1/queue/:appointmentId`) returning wait estimates, current serving token, and queue position without exposing any patient PII (DPDP 2023 compliant).
- **Socket.IO Real-Time Synchronization**:
  - Authenticated handshake via JWT access tokens.
  - Role-aware room partitioning (`doctor:${doctorId}`, `patient:${patientId}`, `queue:${doctorId}:${date}`) ensuring patients only receive their own updates while waiting room displays see anonymous queue numbers.
  - Multi-instance ready with `@socket.io/redis-adapter` pub/sub dissemination in production environments.
  - Broadcasts live events: `queue:token_called`, `queue:consultation_started`, `queue:consultation_finished`, `queue:patient_skipped`.
- **Event-Driven Multi-Channel Notifications**:
  - Strongly typed in-process domain event bus (`AppEventBus`) emitting appointments and queue events.
  - Channel preferences engine (`NotificationPreference`) respecting user toggles for SMS, WhatsApp, and in-app notifications.
  - Automated 24-hour and 1-hour appointment reminder scheduler (`ReminderScheduler`) with idempotent dispatch and automatic cancellation/cleanup on appointment cancellation or rescheduling.

## 11. Web Foundation & Patient Portal Architecture

- **React 19, TypeScript & Design Tokens**:
  - Centralized design system in `apps/web/src/index.css` with semantic CSS variables for the medical emerald palette, dark mode theme tokens, WCAG AA contrast, and glassmorphism headers.
  - Responsive layouts down to 360px mobile viewports.
- **Client Networking & Automatic Token Refresh Queue**:
  - Typed Axios client (`apiClient`) intercepting `401 Unauthorized` responses.
  - Automatically acquires a new access token via `POST /api/v1/auth/refresh`, queuing parallel requests in flight to prevent simultaneous refresh collisions and session revocation.
- **Conflict-Resilient Booking Wizard**:
  - 4-step wizard: slot selection, patient review with 5-minute hold lock, payment (Razorpay online or counter walk-in), and booking confirmation.
  - Empathetic handling of `409 Conflict` if a slot is taken during review, instantly refreshing slots without full-page reloads.
  - Export of confirmed bookings as `.ics` calendar events.
- **Live OPD Queue Client**:
  - Authenticated Socket.IO integration subscribing to `queue:${doctorId}:${date}` rooms.
  - Displays token number, current serving token, patients ahead, and rolling ETA in real time.
- **Consent Sharing & Health Records**:
  - Reverse-chronological timeline of encounters, vitals, prescriptions, and invoices.
  - DPDP Act compliant consent manager allowing patients to generate time-limited doctor access codes and revoke them at will.
- **Internationalization (i18n)**:
  - English and Hindi translations for all primary patient flows.

## 12. Staff and Clinical Portals Architecture (Phase 8)

- **Doctor Consultation Workspace (`/portal/doctor`)**:
  - Live OPD queue console with atomic ticket state transitions (`Call Next`, `Start Consultation`, `Finish`, `Skip`, `Recall`).
  - Integrated clinical encounter workspace displaying patient demographics, emergency allergy alert boxes (e.g., Penicillin hypersensitivity in bright warning red), vitals entry (BP, Pulse, SpO2, Temperature, Weight), chief complaint, clinical examination findings, and provisional diagnosis.
  - **Digital Prescription Builder with Multi-Tier Safety Engine**:
    - Formulary autocompletion querying `/api/v1/clinical/medicines`.
    - Live drug-drug interaction checker calling `/api/v1/clinical/interactions/check`.
    - Real-time allergy contraindication and duplicate therapeutic class detection.
    - Mandatory doctor override confirmation with clinical rationale if warnings are present.
    - Digital signoff generating a verifiable SHA-256 prescription hash with downloadable PDF.
  - Weekly availability rules editor and calendar leave planner.
  - OPD consultation analytics and earnings tracker.

- **Receptionist OPD Desk (`/portal/reception`)**:
  - Fast patient search by name, phone, or appointment ID.
  - One-click Check-in button issuing atomic token numbers (`POST /api/v1/queue/check-in`) with immediate live queue synchronization.
  - **Counter Walk-In Registration Wizard**:
    - Demographics, attending specialist selection, and automated slot reservation (`POST /api/v1/appointments/walkin`).
    - Counter cash and POS card collection with atomic invoice issuance (`INV-YYYY-XXXXX`) and printable PDF tax receipt.
    - Instant auto-checkin issuing live queue tokens for walk-in patients.
  - Hospital OPD doctor roster monitoring duty hours and room assignments.

- **Big-Screen Lobby Display Board (`/display/:departmentId` & `/display`)**:
  - High-contrast, full-screen kiosk interface specifically styled for waiting hall TV displays.
  - Large animated "NOW SERVING" glowing token card, OPD room number, and physician name.
  - "NEXT IN LINE" token queue grid.
  - Real-time Socket.IO synchronization on queue events with audio chime cues.

- **Hospital Administration Portal (`/portal/admin`)**:
  - **Staff Management**: Personnel directory, role-based provisioning (Doctor, Receptionist, Admin) via `/api/v1/admin/users/staff`, and one-click account suspension/activation.
  - **IPD Bed & Ward Occupancy Map**:
    - Visual grid of hospital beds grouped by ward (General Ward A, ICU, Emergency Trauma, Deluxe Private).
    - Color-coded bed tiles: `FREE` (Emerald), `OCCUPIED` (Red with patient name), `CLEANING` (Blue sanitization).
    - Interactive modal to admit patients, mark beds for cleaning, and release beds with audit logging.
  - **Immutable Compliance Audit Inspector**:
    - Server-side paginated audit ledger (`GET /api/v1/audit`) with filters for action, resource type, actor, and date.
    - JSON diff inspector adhering to India's DPDP Act 2023 and NABH guidelines.
  - **Hospital System Settings**: Configuration for hospital branding, emergency helpline, default slot duration, GST percentage (18%), and cancellation refund cutoff policies.

- **Strict Role-Based Access Control (RBAC)**:
  - Route and API enforcement ensuring receptionists cannot view audit logs or start encounters, patients cannot trigger staff check-in, and doctors cannot alter administrative user privileges.

## 13. Analytics Aggregation and AI Triage Architecture (Phase 9)

- **MongoDB Aggregation Pipelines & Executive Dashboards**:
  - Implemented in `apps/api/src/modules/analytics/analytics.service.ts` with date range filters (`today`, `7d`, `30d`, `90d`, `custom`) and multi-criteria facet pipelines.
  - **Revenue Trends**: Daily aggregates with GST breakout and department revenue contributions.
  - **Appointment Outcomes**: Distribution of statuses (`COMPLETED`, `CANCELLED`, `NO_SHOW`, `BOOKED`).
  - **OPD Peak-Hour Heatmap**: 7-day (Sunday–Saturday) × 24-hour matrix identifying bottleneck hours.
  - **Doctor Utilisation Rate**: % booked slot capacity calculated against doctors' weekly availability definitions.
  - **Queue Bottleneck Analysis**: Average wait time and consultation duration aggregated from `QueueTicket` timestamps (`calledAt - createdAt`, `finishedAt - calledAt`).
  - **Transparent Heuristic No-Show Prediction**:
    - Explainable risk score (0–100) combining past no-show ratio (40%), lead time (25%), payment status (20%), and time-of-day slot risk (15%).
    - Proactive "Call Patient" action directly within the admin dashboard.
  - **RFC 4180 CSV Data Export**: Streaming endpoints for appointment records and revenue trend data.
  - **High-Volume Benchmark (`pnpm seed:large`)**: 50,000 appointment batch seeder with MongoDB `explain("executionStats")` reporting sub-second response times on index-covered scans.

- **AI Medical Triage Module & Red-Flag Emergency Bypass**:
  - **Deterministic Safety Gate**: 38 regex patterns covering acute cardiac, stroke (FAST), respiratory distress, hemorrhage, anaphylaxis, and poisoning across English and Hinglish.
  - **Strict LLM Bypass**: Life-threatening symptoms immediately bypass LLM inference, returning emergency hotlines (`108`, `112`) and immediate first-aid guidance.
  - **TriageProvider Interface**:
    - `MockTriageProvider`: Deterministic keyword router for offline development and CI environments.
    - `GeminiTriageProvider`: REST client connecting to Google Gemini 1.5 Flash using structured JSON generation.
  - **DPDP Act 2023 Compliance**: Zero persistence of raw patient symptom text in any database or audit log.
  - **Patient AI Triage Interface (`/triage`)**: Multi-lingual conversational intake wizard with symptom presets, high-contrast emergency takeover alerts, and direct specialist booking routing to `/doctors?department=[slug]`.

## 14. IPD Bed Management and WebRTC Teleconsultation Architecture (Phase 10)

- **Atomic IPD-Lite Bed Management**:
  - **Models**: `Bed` (`apps/api/src/modules/beds/bed.model.ts`) with ward pricing, compound index `{ ward: 1, status: 1 }`, and active patient association; `Admission` (`apps/api/src/modules/beds/admission.model.ts`) with ward transfer history, total stay duration, and billing invoice references.
  - **Atomic Compare-and-Swap Admission**: Implemented via `Bed.findOneAndUpdate({ _id: bedId, status: BedStatus.FREE }, { $set: { status: BedStatus.OCCUPIED, ... } })`. Guarantees exactly one success (201 Created) and one failure (409 Conflict) under simultaneous admission race conditions without external locking overhead.
  - **Ward Transfer Protocol**: Atomically frees the source bed (setting it to `CLEANING`), acquires the target bed, records daily rate adjustments, and pushes an entry to the admission transfer history ledger.
  - **Discharge & Automated Tax Billing**: Computes total stay duration (minimum 1 day rounding), applies ward daily rates, automatically generates a sequential tax invoice (`INV-YYYY-XXXXX`) via `InvoiceService` with 18% GST, and marks the bed for sanitization.
  - **NABH-Compliant Discharge Summary PDF**: Implemented via `DischargePdfService` streaming binary `%PDF-` with hospital branding, clinical diagnosis, hospital course, discharge vitals, physician sign-off, and QR verification codes.
  - **Turnover & Cleaning Protocol**: Dedicated endpoint (`PATCH /api/v1/beds/:id/clean`) allowing housekeeping to return sanitized beds to `FREE` status.

- **Real-Time Visual Ward Board (`LiveBedBoard`)**:
  - Rendered in Admin and Reception portals with live KPI occupancy cards (Total Beds, Available, Occupied, Under Cleaning, Occupancy Rate %).
  - Ward filter pills (`ALL`, `GENERAL_MALE`, `GENERAL_FEMALE`, `ICU`, `EMERGENCY`, etc.).
  - Color-coded bed tiles with patient info, admission diagnosis, daily rate, and quick modal triggers for Admit, Transfer, Discharge, and Bed Sanitization.
  - Real-time multi-browser synchronization over Socket.IO events (`bed:updated`, `bed:admitted`, `bed:transferred`, `bed:discharged`, `bed:cleaned`).

- **Secure WebRTC Teleconsultation System (`TeleconsultPage`)**:
  - **Access & Window Gating**: REST endpoint `GET /api/v1/appointments/:id/teleconsult` validates authentication and ensures the current time falls within the appointment call window (±4 hours).
  - **Socket.IO Signalling Protocol**: Full peer handshake over events `tele:join`, `tele:offer`, `tele:answer`, `tele:ice_candidate`, and `tele:leave`. Unauthorized third parties are rejected with 403 Forbidden / `tele:error`.
  - **Public STUN Traversal**: Configured with Google public STUN servers (`stun:stun.l.google.com:19302`, `stun:stun1.l.google.com:19302`) with architectural documentation on TURN fallback for enterprise symmetric NATs.
  - **Clinical Teleconsultation UI**:
    - Dual local (picture-in-picture) and remote HD video feeds with audio mute and camera toggles.
    - Active call session timer and connection status pill.
    - Side-by-side doctor clinical workspace panel for recording vital signs, observation notes, and consultation findings simultaneously during live video.
    - Integrated "Join Video Room" buttons in Patient Appointments (`MyAppointmentsPage`) and Doctor Workspace (`DoctorWorkspacePage`).

## 15. Production Hardening, Observability, and Deployment Architecture (Phase 11)

- **Observability & Prometheus Metrics Architecture**:
  - **Prometheus Scrape Endpoint (`GET /metrics`)**: Integrated via `prom-client` exposing default runtime metrics alongside customized hospital telemetry:
    - `http_requests_total`: Labeled by HTTP method, route pattern, and status code.
    - `http_request_duration_seconds`: High-resolution histogram tracking request latency percentiles across API routes.
    - `active_websocket_connections`: Real-time gauge of connected Socket.IO clinical clients and lobby displays.
    - `appointments_booked_total`: Monotonically increasing business counter tracking confirmed appointments.
  - **Health & Readiness Probes (`GET /health`, `GET /ready`)**: Active inspection of Mongoose connection state (`readyState === 1`) and Redis client ping status, providing instantaneous liveness/readiness signals for Kubernetes/Docker container orchestrators.
  - **Distributed Request Correlation**: Automated `correlationIdMiddleware` injecting RFC4122 UUID v4 `x-correlation-id` headers, bound to Pino structured log traces.

- **Security Governance & OWASP API Top 10 Hardening**:
  - **Tiered Express Rate Limiters**: Route-group protection isolating critical business vectors (`authRateLimiter` at 10/15m, `bookingRateLimiter` at 60/15m, `paymentRateLimiter` at 60/15m, `triageRateLimiter` at 30/15m, and `generalApiRateLimiter` at 600/15m).
  - **Log Sanitization & PII Redaction**: Automated scrubbing of `authorization`, `cookie`, `password`, `token`, `panCard`, `aadhaar`, and `cvv` parameters from Pino log streams adhering to India's DPDP Act 2023.
  - **Docker Non-Root Hardening**: Multi-stage Docker execution running unprivileged under `USER node` and `nginx`.

- **Frontend Code Splitting & Performance Optimization**:
  - Route-level dynamic imports (`React.lazy` / `Suspense`) across all 18 client routes, reducing entry bundle from 1.15MB to 391KB (66% payload reduction).
  - Vite Rollup chunk optimization isolating `vendor` (React), `query` (TanStack), `icons` (Lucide), and `charts` (Recharts).
  - Nginx SPA web server with Gzip compression, immutable 1-year asset caching, and security headers (`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`).

- **Automated Concurrency Benchmarks & Seeded Demo Persona**:
  - `autocannon` load test suite (`pnpm test:load`) proving **1,920 req/sec** on doctor slot calculations (p99: 103ms) and **2,431 req/sec** on health probes under 50 concurrent client connections with 0 socket errors.
  - One-click demo provisioning (`pnpm seed:demo`) generating 4 test credentials (`ADMIN`, `DOCTOR`, `RECEPTIONIST`, `PATIENT`) with pre-populated patient history, active appointments, queue tickets, and bed occupancy.
