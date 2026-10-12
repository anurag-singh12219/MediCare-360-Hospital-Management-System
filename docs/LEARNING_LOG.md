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

## Phase 3: Appointments, Conflict-Free Booking Engine & Payments (Backend)

- **What was built:** A high-concurrency outpatient booking and payment subsystem:
  1. `Appointment`, `Payment`, `ProcessedWebhook`, and `Waitlist` Mongoose models.
  2. MongoDB partial unique index on `{ doctorId: 1, startAt: 1 }` scoped to active statuses (`HELD`, `BOOKED`, `CHECKED_IN`, `IN_CONSULT`), guaranteeing zero double-booking under arbitrarily high concurrency.
  3. 5-minute atomic slot hold flow with automated background expiration sweeper (`HoldExpiryService`) that releases abandoned holds and notifies waitlisted patients.
  4. Receptionist walk-in booking endpoint with direct cash/card recording bypassing the online hold flow.
  5. Strict state machine transitions (`HELD -> BOOKED -> CHECKED_IN -> IN_CONSULT -> COMPLETED`) rejecting illegal lifecycle skips.
  6. Automated cancellation refund engine with tiered rules (>24h = 100%, 2-24h = 50%, <2h = 0%).
  7. Payment integration with Razorpay orders, HMAC SHA256 signature verification, idempotent webhook processing with replay attack defense, and mock mode for testing environments.
- **Why this architecture:** Naive "check availability then insert" patterns suffer from Time-Of-Check to Time-Of-Use (TOCTOU) race conditions in high-traffic hospital environments. Enforcing exclusivity through MongoDB's partial unique index delegates atomicity to the database storage engine itself, turning potential duplicate appointments into deterministic 409 Conflict responses.
- **Key takeaways:**
  1. MongoDB partial unique indexes automatically release constraint locks when documents transition to terminal states (`CANCELLED`, `EXPIRED`), allowing the same slot to be re-reserved immediately without losing historical audit logs.
  2. In test suites, generating auth tokens directly via helper functions avoids CPU-heavy bcrypt hashing across dozens of setup cycles and prevents test timeouts.
  3. Processing payment webhooks idempotently requires recording event IDs in an atomic transaction before executing business logic, protecting hospital revenue and balances against network retries.

## Phase 4: Payments, Billing, Invoices & Sequential Counters (Backend)

- **What was built:** A production-grade hospital billing, sequential invoicing, and payment reconciliation subsystem:
  1. `Counter` and `Invoice` models with `CounterService` delivering atomic, gap-free, and collision-free invoice numbers (`INV-YYYY-XXXXX`).
  2. Automated invoice generation on booking confirmation and receptionist walk-in checkout.
  3. Server-side PDF receipt generator (`InvoicePdfService`) with custom hospital branding, itemized billing table, GST breakdown, and dynamic QR verification code.
  4. Deterministic late-payment race resolution: safely restores cancelled holds when the slot is still unreserved, or immediately initiates an automated 100% gateway refund when the slot was rebooked by another patient.
  5. Payment reconciliation service (`PaymentReconciliationService`) resolving stale pending transactions.
  6. Public QR verification endpoint (`/api/v1/verify/invoice/:invoiceNumber`) returning authenticity confirmation without exposing patient PII.
- **Why this architecture:** Statutory healthcare compliance mandates sequential, gap-free invoicing without duplicates. Relying on application-level counts or client-side PDF rendering causes concurrency gaps and vulnerability to tampering. Atomic `findOneAndUpdate` combined with streaming server-side PDF generation ensures complete financial and clinical auditing integrity.
- **Key takeaways:**
  1. Atomic MongoDB `$inc` operations with `upsert: true` provide instantaneous, thread-safe sequence numbers without external locking services.
  2. Resolving late payment webhook arrivals requires a two-branch check against the partial unique index: reactivate if still unbooked, or automatically refund 100% to protect hospital trust.
  3. Generating PDFs directly into memory streams via PDFKit avoids disk I/O bottlenecks and temporary file cleanup edge cases.

## Phase 5: Clinical Module, Safety Engine & Consent-Gated Records (Backend)

- **What was built:** A comprehensive clinical workflow engine supporting doctor consultations, multi-tier prescription safety checks, digital prescription signoff, and DPDP-compliant consent sharing:
  1. `Encounter` and `Prescription` models with `EncounterService` managing consultation lifecycles and automatic appointment completion.
  2. Multi-tier clinical safety engine in `PrescriptionService` covering allergy cross-checking (e.g. penicillin vs amoxicillin), duplicate drug classes (e.g. concurrent NSAIDs), and pairwise drug interactions.
  3. Mandatory safety override protocol: warnings prevent saving by default unless acknowledged with an explicit medical justification, which is immediately recorded in `AuditLog`.
  4. Server-side PDF prescription generation with QR verification linking to `/verify/prescription/:hash` (sanitized public output protecting patient PII).
  5. `MedicalRecord` and `Consent` models with `ConsentService` and `RecordService` enabling patient-governed data sharing, time-limited doctor access codes, and revocation.
  6. Unified `GET /patients/:id/timeline` endpoint combining appointments, encounters, prescriptions, and records in chronological order with zero-trust doctor authorization (direct relationship or active consent) and audit logging.
- **Why this architecture:** Patient safety and healthcare privacy (DPDP Act) are paramount. Unchecked prescribing causes severe adverse drug events, while unauthorized electronic health record (EHR) browsing violates medical ethics and statutory regulations. The dual-gate access control mechanism and automated drug safety engine enforce these safeguards at the API layer.
- **Key takeaways:**
  1. Multi-tier safety engines should categorize warnings with actionable clinical severity (`CONTRAINDICATED`, `MAJOR`, `MODERATE`, `MINOR`) and require explicit audit-logged overrides rather than silently ignoring risks.
  2. To comply with privacy laws, public verification QR codes on medical documents must verify authenticity (doctor, institution, issuance timestamp) while strictly stripping patient identity and prescription contents from unauthenticated responses.
  3. Doctor access to medical records should never be granted globally; zero-trust relationship checking (past/present appointment or valid consent grant) must be enforced at the service level on every read.

## Phase 6: Live OPD Queue, Real-Time Layer & Event-Driven Notifications (Backend)

- **What was built:** A high-throughput, low-latency outpatient queue engine, WebSocket event layer, and notification subsystem:
  1. `QueueTicket` model and `QueueService` generating collision-free, gap-free daily OPD tokens (`queue_${doctorId}_${date}`) via atomic Mongo counters, with complete state transitions (`WAITING`, `CALLED`, `IN_CONSULTATION`, `COMPLETED`, `SKIPPED`, `RECALLED`).
  2. Dynamic rolling average calculation (`calculateEstimatedWaitTime`) using the last 20 completed consultations for the doctor to provide realistic waiting estimates.
  3. Privacy-preserving public queue status endpoint (`GET /api/v1/queue/:appointmentId`) returning live queue metrics (current token, patients ahead, wait estimate) without leaking patient identity or PII.
  4. Real-time Socket.IO server with JWT handshake authentication, role-based room segregation (`doctor:${doctorId}`, `patient:${patientId}`, `queue:${doctorId}:${date}`), and Redis adapter support for multi-instance scaling.
  5. Typed in-process domain event bus (`AppEventBus`) dispatching appointments and queue lifecycle events.
  6. Multi-channel notification engine (`NotificationService`) honoring patient preference flags for SMS, WhatsApp, and in-app alerts.
  7. Automated appointment reminder scheduler (`ReminderScheduler`) with 24-hour and 1-hour pre-appointment sweeps, complete with automatic cleanup upon appointment cancellation or rescheduling.
- **Why this architecture:** Morning OPD rushes produce burst concurrency where multiple patients and receptionists check in simultaneously. Decoupling queue state from synchronous HTTP polling via Socket.IO delivers sub-second sync across consultation consoles and waiting room monitors, while atomic counter increments prevent duplicate token chaos.
- **Key takeaways:**
  1. For concurrent daily sequences, atomic MongoDB `$inc` counters with `upsert: true` combined with compound unique indexes `{ doctorId: 1, date: 1, tokenNumber: 1 }` guarantee 100% gap-free uniqueness.
  2. Socket.IO room architectures must separate doctor console rooms from patient-specific and public waiting room display rooms to guarantee zero cross-patient data exposure.
  3. Ensure MongoDB indexes are explicitly synchronized via `syncIndexes()` during integration test initialization to avoid test races before indexes finish building asynchronously in the background.

## Phase 7: Web Foundation and the Patient Portal (Frontend)

- **What was built:** A production-grade, accessible, responsive React 19 web application for patients, incorporating the emerald medical visual identity with state-of-the-art UX:
  1. Centralized CSS design tokens in `apps/web/src/index.css` covering typography (Plus Jakarta Sans/Inter), responsive grid down to 360px, dark mode tokens (`.dark`), skeleton loaders, and glassmorphism headers.
  2. Typed Axios client with automatic 401 refresh token queue: intercepts expired tokens, requests a new access token, and retries queued requests seamlessly without logging out the patient.
  3. Bilingual support (`i18next`) in English and Hindi for primary patient journeys.
  4. Landing page with hero banner, emergency ticker, department directory, featured doctors, health packages, and FAQ accordion.
  5. Doctor search directory with debounced query filtering and live slot picker segregating morning and afternoon clinic sessions.
  6. 4-step booking wizard with active 5-minute hold timer, graceful 409 conflict slot refresh, Razorpay test payment / pay-at-counter options, confetti celebration, and `.ics` calendar export.
  7. Patient portal: My Appointments (upcoming/past, refund-aware cancellations), Live OPD Queue tracker with WebSocket event updates, and consent-gated medical timeline.
- **Why this architecture:** Modern hospital patients expect frictionless digital scheduling, clear countdown timers during checkout, and real-time waiting visibility on mobile devices. Replacing ad-hoc styling with tokens guarantees design cohesion and accessibility, while Axios token queues eliminate abrupt session dropouts.
- **Key takeaways:**
  1. In Vite + React 19 setups with TypeScript `noUnusedLocals`, maintain strict types (`unknown` and explicit interfaces) rather than `any` to satisfy both Vite bundling and lint rules.
  2. 401 response queues must track an `isRefreshing` lock and replay queued requests once the token exchange finishes.
  3. Public assets from legacy sources can be ported into Vite's `public/` directory without altering the legacy source tree.

### Phase 8: Staff and Clinical Portals, Bed Management & RBAC Boundaries

- **What was built:** A comprehensive, multi-role hospital operations suite supporting doctors, receptionists, hospital administrators, and waiting hall displays:
  1. **Doctor Consultation Workspace (`/portal/doctor`)**: Real-time queue board with token controls (`Call Next`, `Start Consultation`, `Finish`, `Skip`, `Recall`), patient allergy contraindication warning box, vitals and notes entry, digital prescription builder with live drug-drug interaction and duplicate therapy detection, override prompt with clinical rationale, weekly schedule editor, and OPD earnings analytics.
  2. **Receptionist OPD Desk (`/portal/reception`)**: Real-time booked appointment lookup, one-click patient check-in atomically issuing tokens, counter walk-in booking wizard with cash/card collection and invoice generation, and doctor roster monitor.
  3. **Big-Screen Lobby Display (`/display/:departmentId`)**: High-contrast, dark-mode kiosk view with animated "NOW SERVING" glowing token card, "NEXT IN LINE" grid, and Socket.IO real-time updates.
  4. **Hospital Administrator Portal (`/portal/admin`)**: Staff and doctor directory with activation/suspension toggles, visual IPD bed board with status tiles (`FREE`, `OCCUPIED`, `CLEANING`), immutable compliance audit log inspector (DPDP Act & NABH aligned), and hospital system settings.
  5. **Strict RBAC Guards**: Verification of role boundaries across routes and APIs (e.g. receptionist cannot access admin audit logs or doctor consultation APIs, patient cannot trigger staff check-in).
- **Why this architecture:** Real-world hospitals require specialized consoles matching operational roles. Doctors need uninterrupted consultation workflows with live pharmacology safety checks, receptionists need fast one-click token issuance and counter cash collection, and administrators require full auditability and IPD bed occupancy visibility.
- **Key takeaways:**
  1. Testing UI components that render asynchronously with mock network clients requires defensive array handling (e.g. `Array.isArray(res.data.data) ? res.data.data : []`) to prevent transient `TypeError: filter is not a function` during test renders.
  2. Big-screen TV displays need dedicated layouts without standard navigation bars to avoid accidental navigation in waiting hall kiosk hardware.
  3. Immutable audit logs must capture both previous and next states (`diff`) alongside IP and user-agent for forensic compliance under India's DPDP Act.

### Phase 9: Analytics Dashboard & Aggregation Engine, and Clinical AI Triage

- **What was built:** An enterprise hospital business intelligence dashboard and a clinically safe, privacy-compliant AI triage engine:
  1. **Hospital Analytics Aggregation Engine (`/api/v1/analytics`)**:
     - MongoDB aggregation pipelines with `$facet` and date bucketing providing: 30-day revenue trends by day and department, appointment status breakdown (`COMPLETED`, `CANCELLED`, `NO_SHOW`), 7×24 peak-hour OPD heatmap, doctor clinical utilisation rates (% of booked capacity), and average patient wait / consultation durations.
     - Transparent heuristic No-Show risk score combining historical visit ratios (40%), booking lead time (25%), payment status (20%), and appointment time-of-day (15%) with explainable risk factors.
     - RFC 4180 CSV export streaming for appointment records and revenue history.
  2. **High-Volume Benchmark (`pnpm seed:large`)**:
     - Batch generation script seeding 50,000 realistic appointments, invoices, and queue tickets in batches of 2,500 docs.
     - MongoDB `explain("executionStats")` verification validating index coverage (`IXSCAN`) and sub-second execution on large datasets.
  3. **Clinically Safe AI Medical Triage Engine (`/api/v1/triage/assess`)**:
     - 38 multi-lingual regex red-flag patterns covering acute cardiac, stroke (FAST protocol), respiratory distress, severe hemorrhage, anaphylaxis, and poisoning across English and Hinglish.
     - **Deterministic Safety Gate**: Life-threatening symptoms immediately trigger red-flag emergency responses (`urgency: EMERGENCY`), returning hotlines (`108`, `112`) and **strictly bypassing any LLM provider**.
     - Pluggable `TriageProvider` architecture (`GeminiTriageProvider` via Google Gemini 1.5 Flash REST client, and deterministic `MockTriageProvider`).
     - **Privacy Guardrail (DPDP Act 2023)**: Zero persistence of raw patient symptom text in any database collection or audit log.
     - IP rate limiting via `triageRateLimiter` (10 requests per 15 minutes).
  4. **Admin Visual Dashboard Tab & Patient Triage Page**:
     - Dedicated "Analytics & KPIs" tab in `AdminDashboardPage.tsx` built with Recharts (`AreaChart`, `PieChart`, `BarChart`, 7×13 heatmap matrix, at-risk table with "Call Patient" action, and CSV export buttons).
     - Conversational patient AI triage wizard (`/triage`) with clinical safety notice, symptom presets, red emergency takeover alert, and direct specialist booking button routing to `/doctors?department=[slug]`.
- **Why this architecture:** Hospitals require deep visual intelligence to balance doctor schedules and prevent OPD bottlenecks without degrading database performance. Simultaneously, patient triage must prioritize clinical safety above all else: acute emergencies cannot rely on generative model latency or hallucination, and patient medical privacy must be strictly preserved under DPDP regulations.
- **Key takeaways:**
  1. Life-critical systems must employ deterministic rule-based safety gates before dispatching to generative LLM providers. In our test suite, vitest spies verify that the LLM provider is invoked 0 times when emergency red-flag symptoms are presented.
  2. Compound indexes (`{ status: 1, startAt: 1, doctorId: 1 }`, `{ patientId: 1, status: 1 }`, `{ startAt: 1, status: 1 }`) are essential to ensure MongoDB pipelines execute as index-covered scans even across 50,000+ historical records.
  3. No-show scoring must be transparent and explainable heuristic logic rather than black-box claims to preserve clinical trust and administrative accountability.

### Phase 10: IPD-Lite Bed Board & Concurrency, and WebRTC Teleconsultation

- **What was built:** An inpatient bed allocation and lifecycle management engine and a secure, peer-to-peer WebRTC teleconsultation system:
  1. **Atomic Inpatient Admission & Concurrency Protection**:
     - MongoDB compare-and-swap update via `findOneAndUpdate({ _id: bedId, status: BedStatus.FREE }, { status: BedStatus.OCCUPIED })`.
     - In simultaneous race conditions admitting different patients to the exact same bed, exactly ONE request commits (201 Created) and the other is rejected with 409 Conflict.
  2. **Inpatient Ward Lifecycle & Automated Billing**:
     - Ward pricing tiers (`GENERAL_MALE: 1500`, `GENERAL_FEMALE: 1500`, `SEMI_PRIVATE: 2800`, `PRIVATE: 4500`, `ICU: 8500`, `EMERGENCY: 2000`).
     - Ward transfers atomically free the source bed for sanitization and transfer patient to the new bed, updating the admission transfer history.
     - Discharge automatically calculates duration (minimum 1 day ceiling), generates an itemized sequential tax invoice (`INV-YYYY-XXXXX`) via `InvoiceService` with 18% GST, and transitions the bed to `CLEANING`.
     - Automated PDFKit discharge summary generator streaming `%PDF-` with hospital accreditation, diagnosis, course in hospital, discharge vitals, doctor sign-off, and QR verification codes.
     - Housekeeping sanitization endpoint (`PATCH /api/v1/beds/:id/clean`) returning cleaned beds to `FREE`.
  3. **Real-Time Visual Ward Board (`LiveBedBoard`)**:
     - Integrated in Admin Dashboard (`/portal/admin`) with live occupancy statistics cards (Total Beds, Available, Occupied, Under Cleaning, Occupancy Rate %).
     - Interactive color-coded bed map synchronized in real time across browsers over Socket.IO events (`bed:updated`, `bed:admitted`, `bed:transferred`, `bed:discharged`, `bed:cleaned`).
     - Action modals for Admission, Ward Transfer, Discharge & Invoice review, and Bed Sanitization.
  4. **WebRTC Teleconsultation System (`TeleconsultPage`)**:
     - REST room gating endpoint (`GET /api/v1/appointments/:id/teleconsult`) validating user authentication and verifying the call is within the scheduled appointment window (±4 hours).
     - Secure Socket.IO signalling exchange (`tele:join`, `tele:offer`, `tele:answer`, `tele:ice_candidate`, `tele:leave`) restricted to the attending doctor and patient. Intruder attempts are rejected with 403 Forbidden.
     - Dual HD video streams (remote participant and local picture-in-picture) with mic mute and camera toggle controls.
     - In-call clinical workspace panel allowing attending doctors to record vital signs and clinical consultation notes simultaneously during the video call.
     - Direct "Join Video Room" navigation buttons in Patient Appointments (`MyAppointmentsPage`) and Doctor Workspace (`DoctorWorkspacePage`).
- **Why this architecture:** Hospital IPD wards cannot tolerate double-allocations during emergency admissions. Using database-level atomic compare-and-swap operations guarantees absolute consistency without requiring external distributed lock managers (e.g., Redlock). For teleconsultations, peer-to-peer WebRTC audio/video keeps sensitive patient streams off application servers, reducing infrastructure cost and latency while preserving DPDP privacy.
- **Key takeaways:**
  1. Atomic document updates with filter preconditions (`findOneAndUpdate({ _id, status: FREE })`) are the cleanest and most resilient mechanism for preventing reservation races in MongoDB.
  2. PDF generation with streaming engines like PDFKit requires explicitly finalizing `doc.end()` and listening on stream chunks to deliver valid `%PDF-` binary payloads to clients.
  3. In WebRTC P2P systems, public STUN servers handle standard consumer NATs, but enterprise hospital networks behind symmetric NATs require TURN relay servers as documented in ADR 0011.

### Phase 11: Hardening, Testing, Documentation and Deployment

- **What was built:** Production hardening, observability infrastructure, automated performance load testing, and showcase documentation for MediCare 360:
  1. **Security & Rate Limiting Hardening**:
     - Route-group tiered rate limiting via `express-rate-limit` protecting auth (`authRateLimiter`), slot holding (`bookingRateLimiter`), payments (`paymentRateLimiter`), triage (`triageRateLimiter`), and global API surface (`generalApiRateLimiter`).
     - Automated log sanitization in Pino (`logger.ts`) redacting authorization headers, cookies, passwords, tokens, PAN, Aadhaar, and CVVs according to India's DPDP Act 2023.
     - Documented comprehensive OWASP API Security Top 10 mitigation matrix in `docs/SECURITY.md`.
  2. **Observability & Prometheus Telemetry**:
     - Standardized Prometheus metrics registry via `prom-client` in `MetricsService` mounting default process/V8 metrics, `http_requests_total`, `http_request_duration_seconds`, `active_websocket_connections`, and `appointments_booked_total`.
     - Prometheus metrics scraping endpoint (`GET /metrics`).
     - Deep database and Redis readiness healthchecks (`GET /health` and `GET /ready`).
  3. **Frontend Bundle Splitting & Optimization**:
     - Converted all 18 routes in `apps/web/src/App.tsx` to `React.lazy` with a medical branded `<Suspense>` loader.
     - Rollup `manualChunks` in `vite.config.ts` isolating `vendor`, `query`, `icons`, and `charts`.
     - Entry bundle slashed from **1,148 kB to 391 kB** (66% reduction), completely resolving Vite chunk size warnings.
  4. **Automated Load Testing with Autocannon**:
     - Script `apps/api/tests/load/load_test_slots.ts` (`pnpm test:load`) benchmarking high-concurrency workloads (50 concurrent connections).
     - Throughput: **2,431 req/sec** on health liveness, **1,920 req/sec** on slot calculation engine (p99: 103ms) with 0 socket errors.
  5. **Seeded Demo Mode Script (`pnpm seed:demo`)**:
     - Created `apps/api/src/scripts/seedDemoMode.ts` provisioning 4 canonical test credentials (`ADMIN`, `DOCTOR`, `RECEPTIONIST`, `PATIENT`) with full patient clinical history, active appointments, queue tickets, and bed occupancy.
  6. **Production Docker Multi-Stage Hardening**:
     - Unprivileged user execution (`USER node`) in `apps/api/Dockerfile`.
     - Custom SPA `apps/web/nginx.conf` with Gzip compression, client-side routing fallback, and immutable caching on Vite assets.
  7. **Complete Documentation Suite**:
     - Created `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/API.md`, Postman collection (`docs/medicare360.postman_collection.json`), and ADR 0012.
- **Why this architecture:** Enterprise hospital platforms handle sensitive health data and life-critical operations. Observability metrics and deep readiness probes ensure container orchestrators can detect stale connections before patients or doctors experience dropped requests. Route-group rate limiting prevents denial-of-inventory attacks on doctor calendars. Frontend code splitting ensures staff on low-bandwidth hospital Wi-Fi experience near-instant initial render times.
- **Key takeaways:**
  1. Route-group rate limiting is vastly superior to single global rate limits: booking holds require tighter quotas to avoid calendar exhaustion, while public health and catalog browsing require generous headroom.
  2. For Vite SPAs, pairing `React.lazy` route code splitting with vendor `manualChunks` produces dramatic bundle savings (66% drop in main entry size) with zero architectural complexity.
  3. Providing a one-click demo seeding script (`pnpm seed:demo`) alongside explicit demo credentials turns complex enterprise software into an immediately testable product for stakeholders and technical interviews.
