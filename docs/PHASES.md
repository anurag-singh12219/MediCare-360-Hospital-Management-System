# MediCare 360 – Phase Prompts

Use with: _"Execute Phase N from docs/PHASES.md. Follow docs/MASTER_SPEC.md and the Standing Rules."_ Each phase lists Goal, Tasks, and an Acceptance checklist. Do one at a time.

### Phase 0: Repository bootstrap and tooling

**Goal:** a clean monorepo where one command starts everything.

**Tasks**

- Create the pnpm monorepo (`apps/api`, `apps/web`, `packages/shared`) with strict TypeScript project references, ESLint, Prettier, Husky + lint-staged, commitlint.
- `apps/api`: Express app factory (`app.ts`) separate from `server.ts`, zod-validated `env.ts` (fails fast with readable errors), pino logger with request ids, central error handler, `/health` and `/ready`, graceful shutdown.
- `docker-compose.yml`: api, web, MongoDB as a **single-node replica set** (needed for transactions), Redis. Provide `docker-compose.dev.yml` or profiles for hot reload.
- `.env.example` for every app, a `Makefile` or root scripts (`pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm build`, `pnpm seed`).
- GitHub Actions: install, lint, typecheck, test, build, `pnpm audit`.
- Docs skeleton: `README.md`, `docs/ARCHITECTURE.md`, `docs/adr/0001-monorepo.md`, `docs/LEARNING_LOG.md`.
- Initialise `packages/shared` with the enums (roles, appointment statuses) and one example Zod schema consumed by both apps.

**Acceptance**

- [ ] `docker compose up` brings up api, web, mongo (replica set initiated), redis; `/health` returns 200.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` all pass; CI is green on a pushed branch.
- [ ] Starting the API with a missing env var prints a clear error and exits.

### Phase 1: Authentication, users and RBAC (backend)

**Goal:** one secure identity system replacing Clerk plus custom JWT.

**Tasks**

- Models: `User`, `Session`, `Patient` (profile created on patient registration), plus `AuditLog` and the audit middleware (also usable as a service call).
- Endpoints under `/api/v1/auth`: register (patient only), login, refresh, logout, logout-all, verify-email, forgot-password, reset-password, change-password, `me`.
- Token strategy exactly as in Master Spec 3.8 (15-minute access token; hashed refresh token in httpOnly cookie; rotation; reuse detection revokes the family).
- Password hashing with argon2 or bcrypt (cost configurable), password policy, login throttling per IP and per account, generic error messages (no user enumeration).
- `requireAuth`, `requireRole(...roles)` and `requireOwnershipOrRole` helpers. Admin endpoints to create staff users (DOCTOR, RECEPTIONIST, ADMIN) with a forced password change.
- Mail service interface (Resend or Nodemailer) with an HTML template for verification and reset; use a console transport in dev and tests.
- Swagger/OpenAPI generated from Zod schemas, served at `/api/docs`.
- Seed script creates one admin from env vars.

**Acceptance**

- [ ] Integration tests cover: register, duplicate email, wrong password, lockout, refresh rotation, **replaying an old refresh token revokes the session family**, role-forbidden access returns 403, expired token returns 401.
- [ ] No password hash or token is ever returned or logged.
- [ ] Audit log records login success and failure.

### Phase 2: Hospital catalogue, availability and the slot engine

**Goal:** doctors, departments and computed slots with no string dates.

**Tasks**

- Models: `Department`, `Doctor`, `AvailabilityRule`, `Leave`, `Package` (replaces legacy Service). CRUD for admin; doctors can edit their own bio, fee and availability within limits set by admin.
- Doctor image upload to Cloudinary through a service with type and size validation and deletion of the old image when replaced.
- `GET /doctors` with filters (department, name or specialization via **text index or escaped prefix**, language, fee range, available-on date), pagination and sorting. Appointment counts and ratings must come from precomputed counters or a single aggregation, never a join of all appointments.
- `GET /doctors/:id/slots?date=YYYY-MM-DD` implementing the slot engine from Master Spec 3.8 with Asia/Kolkata handling and a shared date helper in `packages/shared`. Add Redis caching with invalidation hooks.
- Seed script (`pnpm seed`) creating 8 departments, 30 doctors with realistic Indian names, specialisations, fees, weekly rules, 10 health packages, 40 medicines, an interaction table, and 3 demo users per role. The seed must be re-runnable (idempotent).
- Port the visual content (doctor photos, package images) from `legacy/frontend/src/assets` into `apps/web/public/seed-images` for later use.

**Acceptance**

- [ ] Unit tests for slot generation: weekday rules, leave overlap, past-slot removal, DST-free timezone conversion, boundaries at midnight.
- [ ] Searching with regex characters such as `.*(` does not crash or hang.
- [ ] Listing 30 doctors performs a bounded number of queries (show the query plan with `explain` in the ADR).

### Phase 3: Appointments, booking engine and waitlist

**Goal:** conflict-free booking, the core differentiator.

**Tasks**

- Single `Appointment` model with the **partial unique index** from Master Spec 3.7, status state machine (allowed transitions defined in `packages/shared` and enforced in one service function; invalid transitions return 409).
- Endpoints: `POST /appointments/hold`, `POST /appointments/:id/confirm` (internal use by payments and cash flow), `POST /appointments/walk-in` (receptionist), `PATCH /appointments/:id/cancel`, `PATCH /appointments/:id/reschedule` (atomic: hold the new slot first, then release the old one, inside a transaction), `GET /appointments` (role-scoped), `GET /appointments/:id`.
- BullMQ job that releases expired holds; jobs live in `apps/api/src/jobs` with their own tests.
- `Waitlist` model and endpoints; on cancellation or expired hold, promote the first waitlist entry (hold a slot for them for 15 minutes and notify).
- No-show risk heuristic (Master Spec 3.8) computed at booking and stored.
- Idempotency-Key support on hold creation.
- Appointment type PACKAGE uses `Package` data and a configurable resource (lab or department slot pool); keep it simple: a package has its own availability rules just like a doctor.

**Acceptance**

- [ ] **Concurrency test:** 50 parallel hold requests for the same doctor and slot produce exactly 1 success and 49 HTTP 409 responses.
- [ ] State machine tests cover every allowed and forbidden transition.
- [ ] A hold that is not confirmed in 5 minutes frees the slot (use fake timers or a short TTL in tests).
- [ ] Patients cannot read or cancel other patients' appointments (403/404).

### Phase 4: Payments, billing and invoices

**Goal:** safe online payments and professional invoices (fixes the legacy payment flow).

**Tasks**

- `PaymentProvider` interface with `RazorpayProvider` and a `FakeProvider` for tests and offline demos.
- `POST /payments/orders` (amount computed on the server from the appointment or package), `POST /payments/verify` (client signature check), `POST /payments/webhook` (raw body, signature verified, idempotent by event id, safe to receive twice and out of order).
- Cash flow: receptionist records cash payment; this confirms the appointment and writes the payment record.
- Refunds per the policy in Master Spec 3.8, with a payment status history. Reconcile job for payments stuck in PENDING.
- `Invoice` with a sequential unique number (use an atomic counter collection), GST/tax fields configurable, line items, PDF generation (clinic header, patient, items, QR to a verification URL), download endpoint, email on payment success.
- Never confirm an appointment by guessing; confirmation is only by `providerOrderId` linked at order creation.

**Acceptance**

- [ ] Tests: tampered signature rejected, duplicate webhook processed once, amount mismatch rejected, refund tiers correct, hold expiry racing with a late payment resolves safely (refund or confirm, documented).
- [ ] Invoice numbers are unique and gap-free under parallel creation (test).
- [ ] A PDF invoice opens correctly and shows correct totals.

### Phase 5: Clinical module (encounters, prescriptions, records, consent)

**Goal:** the doctor's real workflow and the patient's medical history.

**Tasks**

- `Encounter` created when a doctor starts a consultation: vitals, complaints, diagnosis, notes, follow-up date. Completing it moves the appointment to COMPLETED and can auto-create a FOLLOWUP booking suggestion.
- `Medicine` and `Interaction` seed catalogue and search endpoint; `Prescription` with the safety checks from Master Spec 3.8 (allergy, duplicate class, interaction). Warnings returned with severity; override requires an explicit acknowledgement flag that is audited.
- Prescription PDF with doctor details, medicines table, signature block, and a QR code to `/verify/:hash` (public page showing only doctor name, date and validity, never patient data).
- Medical records upload (PDF/JPG/PNG, size limit, Cloudinary private delivery or signed URLs) and a unified **patient timeline** endpoint (appointments, encounters, prescriptions, records, sorted by time).
- **Consent sharing:** patient creates a share (selected records, recipient doctor or one-time code, expiry), can revoke it; the recipient views via a scoped endpoint; every access is audited. Doctors may only see patients with a relationship (past or current appointment) or a valid consent.
- All reads of patient data call the audit service.

**Acceptance**

- [ ] Tests: doctor without a relationship gets 403; expired and revoked consent is rejected; allergy warning fires for a penicillin allergy with amoxicillin; duplicate-class warning fires.
- [ ] Audit log shows who viewed which patient timeline.
- [ ] Verification page returns valid for a genuine hash and invalid for a modified one.

### Phase 6: Live queue, real-time layer and notifications

**Goal:** the live OPD queue (U1) and event-driven notifications.

**Tasks**

- Socket.IO server authenticated with the access token, role-aware rooms, reconnect-safe design (client always refetches state on connect), Redis adapter so it scales to multiple instances.
- `QueueTicket` module: check-in issues the next token atomically (unique index plus retry), actions: call next, skip, recall, start, finish. ETA calculation from the rolling average of the doctor's last 20 consultations. Public-safe `GET /queue/:appointmentId` for the patient's position and ETA.
- Domain events (`appointment.booked`, `queue.called`, and so on) published on a small in-process event bus and consumed by the notification module.
- `Notification` model, in-app notification endpoints (list, unread count, mark read), email templates, BullMQ delayed reminders at 24 hours and 1 hour before, "you are next" when position is 2, cancellation and waitlist messages. SMS/WhatsApp provider interface with a mock implementation that logs.
- Users can control notification preferences per channel.

**Acceptance**

- [ ] Two simulated clients (doctor and patient) receive the same queue update within a second in an integration test using socket.io-client.
- [ ] 20 parallel check-ins for one doctor yield tokens 1 to 20 with no duplicates.
- [ ] Cancelling a booking schedules no reminders; rescheduling replaces them.
- [ ] Killing and restarting the socket connection restores correct state.

### Phase 7: Web foundation and the patient portal

**Goal:** a polished, accessible React app for patients, reusing the legacy visual identity (emerald palette, hero, doctor cards, testimonials) but built cleanly.

**Tasks**

- Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui. Design tokens in one theme file (no `dummyStyles.js`). Dark mode, responsive down to 360 px, WCAG AA contrast, keyboard navigation, skeleton loaders, empty and error states on every list.
- App shell: router with lazy-loaded route groups per role, protected routes, role redirect after login, 403 and 404 pages, error boundary.
- One typed API client (axios or fetch wrapper) with an interceptor that refreshes the access token once on 401 and queues parallel requests; types come from `packages/shared`. TanStack Query for all server state; sonner for toasts.
- Pages: landing (hero, departments, featured doctors, packages, testimonials, FAQ), login and register with verification flow, forgot and reset password, doctor search with filters and debounced input, doctor detail with a **live slot picker**, package detail, booking wizard (select slot → patient details → payment with Razorpay checkout or pay-at-counter → confirmation with calendar `.ics` download), My Appointments (cancel, reschedule), **Live Queue page** (token, position, ETA via Socket.IO), medical timeline, prescriptions and invoice downloads, records upload, consent sharing manager, notification centre, profile and security settings.
- Show a 5-minute hold countdown during checkout and handle the 409 "slot just taken" case gracefully by refreshing slots.
- i18next with English and Hindi for the main patient flows. PWA manifest and service worker (installable, offline fallback page).

**Acceptance**

- [ ] A new user can register, verify, find a doctor, book, pay in Razorpay test mode and see the live queue end to end.
- [ ] Two browsers racing for the same slot: one succeeds, the other sees a friendly message.
- [ ] Lighthouse scores of 90 or higher for Accessibility and Best Practices on the landing page; no console errors.
- [ ] Component tests for the booking wizard and the auth refresh interceptor.

### Phase 8: Doctor, receptionist and admin portals

**Goal:** the staff experience that makes it a real hospital system.

**Tasks**

- **Doctor portal:** today's queue board with call next, skip, start, finish; consultation screen (patient summary and allergies at top, vitals form, notes, diagnosis, **prescription builder with live safety warnings**, follow-up scheduling); availability and leave manager (weekly rules editor, calendar view); patient list limited to treated patients; own earnings and statistics.
- **Receptionist desk:** quick patient search or create, walk-in booking, check-in button that issues a token, cash collection and invoice, full-day schedule of all doctors, big-screen **lobby display page** (`/display/:departmentId`) that shows current and next tokens in real time (great for demos).
- **Admin portal:** staff and doctor management, departments, packages, ward and bed management, user activation or suspension, **audit log viewer with filters**, system settings (slot defaults, refund policy, tax, clinic details).
- Tables use server-side pagination, sorting and filtering with URL-synced state. Consistent form handling with React Hook Form + Zod schemas shared from `packages/shared`.

**Acceptance**

- [ ] Full staff demo works with seeded data: reception checks in a patient, the doctor calls and completes the consultation, a prescription PDF is issued, the patient sees updates live, the invoice is generated.
- [ ] Role boundaries verified in tests: a receptionist cannot open admin pages or doctor consultation APIs.
- [ ] Lobby display updates without refresh.

### Phase 9: Analytics dashboard and AI triage

**Goal:** decision support for admins and a smart front door for patients.

**Tasks**

- Analytics endpoints (aggregation pipelines with `$facet`, `$dateTrunc` or equivalent) for: revenue by day and by department, appointments by status, peak-hour heatmap, doctor utilisation (booked slots / available slots), average wait and consultation time, no-show rate and the top at-risk upcoming bookings. Add the right compound indexes and document with `explain` output.
- Admin dashboard page with Recharts: KPI cards, revenue line chart, status donut, heatmap, utilisation bars, date-range filter, CSV export.
- Triage module following Master Spec 3.8: rule-based red-flag layer with unit tests (at least 30 phrases including Hindi-English mixed examples), LLM provider interface with a Gemini implementation and a deterministic mock for tests, Zod-validated output, rate limiting per user, no persistence of raw symptom text beyond a short-lived session, clear disclaimer.
- Patient UI: "Not sure which doctor?" chat-style form that returns suggested department, urgency and a button to open filtered doctors. Emergency result shows a prominent call-ambulance message.
- Optional, if time permits: plain-language summary of a prescription for the patient, generated by the same LLM interface with strict instructions not to add medical advice.

**Acceptance**

- [x] Analytics endpoints respond quickly on a seeded dataset of 50,000 appointments (provide a `pnpm seed:large` script and record timings in the README).
- [x] Red-flag inputs never reach the LLM (tested with a spy on the provider).
- [x] Invalid or malicious LLM output is rejected and the safe fallback is returned.

### Phase 10: IPD-lite bed board and teleconsultation (choose by remaining time)

**Goal:** broaden the system to a real hospital. Deliver **10A first**; do **10B** only if time allows.

**10A Bed management**

- Models and endpoints for wards, beds, admissions: admit (assign a free bed atomically), transfer, discharge (generates a discharge summary PDF and a final invoice including bed charges per day), bed status FREE, OCCUPIED, CLEANING.
- Admin and receptionist UI with a visual ward map (grid of bed tiles, colour-coded) updating in real time through sockets, and occupancy statistics.
- Tests: two simultaneous admissions to the same bed result in one success.

**10B Teleconsultation**

- Appointment type TELE: a WebRTC video room per appointment with signalling over Socket.IO, access only for the patient and the doctor within a window around the appointment time, mute, camera toggle and end call; encounter notes continue in the doctor's consultation screen. Use a public STUN server and document the TURN limitation. If WebRTC proves unstable, fall back to a signed link to a Jitsi room and explain the trade-off in an ADR.

**Acceptance**

- [x] Bed board shows live changes across two browsers.
- [x] (10B) Two browsers can complete a video call on localhost and unauthorised users are refused.

### Phase 11: Hardening, testing, documentation and deployment

**Goal:** make it production-ready and interview-ready.

**Tasks**

- Security review against Master Spec 3.10: run through the OWASP API Top 10, fix gaps, add rate limits per route group, check CORS, cookies, headers, file upload paths, log redaction. Write `docs/SECURITY.md`.
- Test completion: API coverage of 70 percent or more on services, Playwright flows (register and book, receptionist check-in, doctor consultation, concurrent booking race). Add a load test with k6 or autocannon for slot listing and booking, and record the numbers.
- Observability: structured logs with request ids, a metrics endpoint (prom-client) and a short Grafana or logging note, Sentry (free tier) optional for both apps.
- Performance: indexes verified, Redis caching verified, frontend bundle analysis, route-level code splitting, image optimisation.
- Docker multi-stage production images, non-root user, health checks. Deploy: web on Vercel, API on Render or Railway, Atlas, Redis. Provide `docs/DEPLOYMENT.md` with every environment variable.
- Documentation: polished `README.md` (badges, screenshots or GIFs, architecture diagram as Mermaid, feature list, tech stack, how to run in 3 commands, demo credentials, API docs link), `docs/ARCHITECTURE.md` (diagrams for booking flow, payment flow, queue flow, auth refresh flow), ADRs, ER diagram of collections, `docs/API.md` or the Postman collection, and a **seeded demo mode** so a recruiter can try it with one click per role.
- Final cleanup: remove dead code, unused dependencies, console logs; tag release `v1.0.0` and write a CHANGELOG.

**Acceptance**

- [ ] A stranger can clone the repo and have the full app running with seeded data in under 10 minutes by following the README only.
- [ ] CI green; deployed URLs work; demo credentials documented; no secrets in git history (check with gitleaks).
- [ ] The load test results and test coverage numbers appear in the README.
