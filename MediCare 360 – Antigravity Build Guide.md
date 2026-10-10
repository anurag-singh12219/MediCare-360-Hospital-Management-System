# MediCare 360 – Antigravity Build Guide

_Hospital Management System (MERN + TypeScript). Prepared after reviewing your MediCare-Site-main source code._

**What this document contains:** (1) what I found in your current code, (2) exactly how to feed it to Antigravity, (3) the Master Spec (save as `docs/MASTER_SPEC.md`), (4) the Phase Prompts (save as `docs/PHASES.md`), (5) resume and interview material.

## 1. What I found in your current code

**Stack today:** React 19 + Vite + Tailwind 4 frontend (patient site and doctor panel, about 9,300 lines of JSX), a separate admin React app, Express + Mongoose controllers, Clerk for patient login, a hand-rolled JWT for doctors, Stripe Checkout (INR), Cloudinary uploads.

**Important:** the zip is incomplete. The backend contains only `controllers/` and `models/` (some files are excerpts), with no `server.js`, routes, middleware or `.env`. The admin app has no `package.json`. So treat it as a _functional reference_ (what the product does and how the screens look), not as a base to patch. That is one more reason to rebuild properly.

**Good parts worth keeping:** the domain idea (doctors, services/health checkups, appointments, payments), the doctor schedule concept, the emerald UI look, the doctor and service pages.

**Problems that a senior reviewer would flag (all must be fixed in the rebuild):**

1. **Double booking is possible.** Doctor slots live in a `Map<string, string[]>` on the doctor document and nothing prevents two patients booking the same slot.
2. **Dates and times are strings** (`date`, `time`, or `hour/minute/ampm`). No timezone, no range queries, and the parsing code is duplicated in several controllers.
3. **Two near-identical systems:** `Appointment` and `ServiceAppointment` (about 600 duplicated lines). They should be one model with a `type`.
4. **Unsafe payment confirmation:** `confirmPayment` falls back to matching an appointment by fee amount within the last 15 minutes, which can confirm the wrong booking. There is no Stripe webhook and no idempotency.
5. **Regex injection / ReDoS:** `new RegExp(search)` is built straight from query strings in `getAppointments` and `getDoctors`.
6. **Fragmented auth:** Clerk for patients, custom JWT in `localStorage` for doctors (XSS-exposed), an `owner` / `MAJOR_ADMIN_ID` workaround, client-supplied `owner` and `doctorName` trusted by the server, and `bcryptjs` listed as a _frontend_ dependency.
7. **Scaling issue:** `getDoctors` does a `$lookup` over every appointment of every doctor on each list call. Doctor name and image are copied into each appointment (denormalised without a sync strategy).
8. **Frontend hygiene:** raw `fetch` with several different `API_BASE` / `DEFAULT_HOST` constants, two toast libraries, styles in `dummyStyles.js`, no TypeScript, no tests, no shared validation, no consistent error format.
9. **Data contract bug:** `Testing Data.txt` sends service slots in a format the controller regex only half-handles.

The rebuild below fixes every item and adds real hospital workflow, so the project reads as "system design" and not just "CRUD with a UI".

## 2. How to use this with Antigravity

**Short answer: yes, give it your old source, but as a read-only reference folder, together with the prompt files. Do not ask it to "upgrade" the old code.** Rebuild from scratch and let the old code only inform features and UI.

**Step by step**

1. Create a folder `medicare360/`. Inside it create:
   - `legacy/` : unzip your project here (delete any `node_modules`). Mark it read-only in your mind; the agent must never edit it.
   - `docs/MASTER_SPEC.md` : paste Section 3 of this document.
   - `docs/PHASES.md` : paste Section 4 of this document.
2. Open `medicare360/` as the workspace in Antigravity. If your version supports workspace rules or workflows (files the agent always reads), save the "Standing Rules" part of the Master Spec there too. If not, paste those rules at the start of each new conversation.
3. **First message (copy exactly):** _"Read docs/MASTER\_SPEC.md completely and skim legacy/ to understand the existing features and screens. Do NOT write any code yet. Reply with an implementation plan: repo layout, risks, open questions, and the order you will follow from docs/PHASES.md. Wait for my approval."_
4. Review the plan, answer its questions, then approve.
5. **Run one phase at a time:** _"Execute Phase 0 from docs/PHASES.md. Follow the Standing Rules. When finished, show me the acceptance checklist with evidence (test output, commands to run)."_ Start a fresh conversation for each phase so context stays clean. Never ask for "the whole project at once".
6. After each phase: run it yourself, tick the acceptance checklist, commit, and only then move on. If something breaks, paste the exact error and say: _"Find the root cause first, explain it, then fix it. Do not rewrite unrelated files."_
7. Use the agent's planning mode for architecture-heavy phases (0 to 6) and fast mode for UI polish phases.

**Accounts and tools to prepare first:** Node 20+, pnpm, Docker Desktop, Git and a GitHub repo, MongoDB Atlas free cluster (Docker Mongo is used locally), Cloudinary (free), Razorpay test keys (free, test mode), an email provider (Resend free tier or Gmail SMTP), a free LLM API key (Google AI Studio / Gemini), and Vercel plus Render or Railway accounts for deployment.

**Most important advice for placements:** the AI writes the code, but you must be able to _explain_ it. After each phase, read the diff, and write 5 lines in your own words in `docs/LEARNING_LOG.md` about what was built and why. Interviewers ask "why did you choose X" and "what happens if two users book at the same time". Section 5 prepares you for that.

## 3. MASTER SPEC (save as docs/MASTER\_SPEC.md)

### 3.1 Role and mission

You are a senior full-stack engineer and system designer. Build **MediCare 360**, a production-grade Hospital Management System using the MERN stack with TypeScript. The folder `legacy/` holds an older, partial, JavaScript version of a similar project. Use it **only** to learn the existing features and the visual style. Never copy its code, never edit it, and fix the weaknesses listed in Section 3.10.

The result must be deployable, tested, documented, secure, and impressive enough to be the flagship project on a fresher's resume.

### 3.2 The real-world problem

Small and mid-size hospitals and clinics in India still depend on paper tokens, phone-call bookings and WhatsApp. This causes: double-booked slots, unpredictable waiting with crowded lobbies, no-shows that waste doctor time, lost paper records, manual billing mistakes, and no audit trail of who saw patient data.

MediCare 360 gives one platform for: online and walk-in appointments, conflict-free scheduling, a **live OPD queue with waiting-time estimate**, digital records and prescriptions, billing and payments, bed management, analytics, and consent-based data sharing.

### 3.3 Users and roles (RBAC)

| Role         | Can do                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| PATIENT      | Register, search doctors, book, pay, track live queue, view own records, prescriptions, invoices, share records with consent |
| DOCTOR       | Manage own availability, see today's queue, run consultations, write prescriptions, view patients they treated               |
| RECEPTIONIST | Create walk-in bookings, check patients in, manage queue, collect cash payments, create invoices                             |
| ADMIN        | Manage staff, departments, doctors, services/packages, beds, view analytics and audit logs                                   |

A patient can only ever access their own data. A doctor can only access patients with whom they have an appointment or encounter. Enforce this in the service layer, not only in routes.

### 3.4 Feature scope

**Core (must ship):** authentication with RBAC; departments and doctor directory with search and filters; availability engine; booking with payment; appointment lifecycle; receptionist walk-ins; doctor consultation workflow (vitals, notes, diagnosis); prescriptions as PDF; patient medical timeline; health packages (the legacy "Services" such as Full Body Checkup, now bookable); invoices; email notifications; admin dashboard.

**Stand-out features (the uniqueness):**

- **U1 Live OPD queue and ETA.** Token numbers per doctor per day, real-time position and estimated wait via Socket.IO, "your turn is near" notification.
- **U2 Conflict-free booking.** Database-enforced uniqueness, 5-minute slot hold during payment, waitlist that auto-promotes when someone cancels.
- **U3 Smart triage assistant.** Patient describes symptoms; a rule-based red-flag check runs first (chest pain, stroke signs, severe bleeding and similar show an emergency message and never go to the LLM); otherwise an LLM returns schema-validated JSON with suggested department, urgency level and follow-up questions. Always show a "not a medical diagnosis" disclaimer.
- **U4 Prescription safety checks.** Rule-based warnings for patient allergies, duplicate drug classes, and a small curated interaction table. Prescription PDF carries a QR code that opens a public verification page (hash-based, no patient data exposed).
- **U5 Consent-based record sharing.** Patient generates an expiring, revocable link or code to share selected records with another doctor. Every access is audited.
- **U6 Audit trail.** Every read or write of patient data creates an audit log (who, what, when, IP). Admin can search it. Mention data-protection awareness (India's DPDP Act principles: consent, purpose limitation, minimal data) in docs.
- **U7 Analytics with no-show risk.** Aggregation-pipeline dashboards (revenue, peak-hour heatmap, doctor utilisation, no-show rate) and a transparent heuristic no-show risk score on each booking, so receptionists can overbook or call to confirm.
- **U8 IPD-lite bed board.** Wards, beds, admit and discharge, live occupancy board.
- **U9 (stretch) Teleconsultation** using WebRTC with Socket.IO signalling, for appointments of type TELE.
- **U10 (small but visible)** English and Hindi UI (i18next), installable PWA, dark mode.

### 3.5 Tech stack (fixed; do not substitute without asking)

- **Monorepo:** pnpm workspaces: `apps/api`, `apps/web`, `packages/shared`.
- **Backend:** Node 20, Express, TypeScript (strict), Mongoose 8, Zod validation, JWT (access + refresh with rotation), argon2 or bcrypt, helmet, cors, express-rate-limit, express-mongo-sanitize, pino logging, Socket.IO, BullMQ + Redis, Nodemailer or Resend, PDFKit (or Puppeteer-free PDF library), Cloudinary, Razorpay SDK, swagger-ui + OpenAPI generated from Zod.
- **Frontend:** React 19, Vite, TypeScript, React Router 7, Tailwind CSS 4, shadcn/ui, TanStack Query, React Hook Form + Zod, Zustand (small client state only), Recharts, i18next, Socket.IO client, lucide-react, one toast library (sonner).
- **Shared package:** Zod schemas, inferred TypeScript types, enums and constants used by both apps, so the API contract has one source of truth.
- **Testing:** Vitest, Supertest, mongodb-memory-server (replica set mode), React Testing Library, Playwright for 3 to 5 end-to-end flows.
- **DevOps:** Docker (multi-stage), docker-compose (api, web, mongo as single-node replica set, redis), GitHub Actions CI (install, lint, typecheck, test, build), ESLint + Prettier, Husky + lint-staged, Conventional Commits.
- **Deploy targets:** web on Vercel, API on Render or Railway, MongoDB Atlas, Redis on Upstash or Railway.

### 3.6 Architecture

Backend layers: **route → controller (thin) → service (business rules) → repository (Mongoose)**. Organise by domain module. Controllers never touch Mongoose directly.

```
medicare360/
  legacy/                 (read-only reference)
  docs/                   MASTER_SPEC.md, PHASES.md, ARCHITECTURE.md, LEARNING_LOG.md, ADRs
  packages/shared/        zod schemas, types, enums
  apps/api/src/
    config/  (env validation with zod, db, redis, logger)
    common/  (errors, middleware, utils, pagination, audit)
    modules/ auth, users, departments, doctors, availability, appointments,
             queue, payments, billing, encounters, prescriptions, records,
             consent, notifications, analytics, triage, ipd, tele
    jobs/    (BullMQ workers: reminders, hold-expiry, reconcile)
    sockets/
    app.ts   server.ts
  apps/web/src/
    app/ (router, providers)  components/ui  features/<module>  lib/ (api client, socket)
    pages/   (patient, doctor, reception, admin portals)  i18n/  hooks/
  docker-compose.yml  .github/workflows/ci.yml  README.md
```

One web app with **role-based portals** replaces the legacy three separate apps (frontend, doctor panel, admin).

### 3.7 Data model (key collections and indexes)

- **users:** email (unique), phone, passwordHash, role, isVerified, status, lastLoginAt.
- **sessions:** userId, refreshTokenHash, family, expiresAt (TTL index), userAgent, ip, revokedAt.
- **patients:** userId, dob, gender, bloodGroup, allergies\[\], chronicConditions\[\], emergencyContact, abhaId (optional).
- **doctors:** userId, departmentId, specialization, qualifications, experienceYears, consultationFee, languages\[\], bio, slotDurationMin, rating aggregate, text index on name, specialization and bio.
- **departments:** name, slug, description, icon.
- **availabilityRules:** doctorId, weekday, startTime, endTime, mode (IN\_PERSON or TELE); **leaves:** doctorId, fromDate, toDate, reason. Slots are _computed_ from rules minus leaves minus booked appointments; they are not stored as strings.
- **appointments:** patientId, doctorId, type (CONSULT, PACKAGE, TELE, FOLLOWUP), packageId, startAt (UTC Date), endAt, status (HELD, BOOKED, CHECKED\_IN, IN\_CONSULT, COMPLETED, CANCELLED, NO\_SHOW, RESCHEDULED), source (ONLINE, WALKIN), holdExpiresAt, noShowRisk, createdBy. **Partial unique index** on `{doctorId, startAt}` where status is in `[HELD, BOOKED, CHECKED_IN, IN_CONSULT]`. This is what makes double booking impossible.
- **waitlist:** patientId, doctorId, date, status, createdAt.
- **queueTickets:** appointmentId, doctorId, date, tokenNumber, status (WAITING, CALLED, IN\_CONSULT, DONE, SKIPPED), calledAt, startedAt, finishedAt. Unique on `{doctorId, date, tokenNumber}`.
- **encounters:** appointmentId, patientId, doctorId, vitals{bp, pulse, temp, spo2, weight}, complaints, diagnosis\[\], notes, followUpDate.
- **prescriptions:** encounterId, items\[{medicineId, dose, frequency, durationDays, instructions}\], warnings\[\], verificationHash, pdfUrl.
- **medicines:** name, genericName, drugClass, form, strength (seeded catalogue); **interactions:** drugClassA, drugClassB, severity, note.
- **records:** patientId, type (REPORT, SCAN, OTHER), fileUrl, uploadedBy, tags.
- **consents:** patientId, grantedToDoctorId or code, recordIds\[\], expiresAt, revokedAt.
- **packages:** name, description, price, instructions\[\], departmentId, active (replaces legacy Service).
- **invoices:** number (sequential, unique), appointmentId or admissionId, lineItems\[\], tax, total, status; **payments:** invoiceId, provider, providerOrderId, providerPaymentId (unique, sparse), amount, status, rawEventId, paidAt.
- **wards / beds / admissions:** ward, bed number, status (FREE, OCCUPIED, CLEANING), patientId, admittedAt, dischargedAt.
- **notifications:** userId, channel, template, payload, status, readAt.
- **auditLogs:** actorId, role, action, resourceType, resourceId, ip, at (TTL optional), diff summary.

Use timestamps everywhere. Store all instants as UTC `Date`; display in `Asia/Kolkata` using a shared helper. Add compound indexes for every list query and justify them in `docs/ARCHITECTURE.md`.

### 3.8 Key design decisions

**Slot engine.** `getSlots(doctorId, date)` = generate from availability rules for that weekday, remove leaves, remove slots whose appointment is in an active status, remove past slots. Cache per doctor and date in Redis for 30 seconds; invalidate on booking.

**Booking flow.** (1) `POST /appointments/hold` creates an appointment with status HELD and `holdExpiresAt = now + 5 min`; the partial unique index rejects a second hold with HTTP 409. (2) Patient pays (or chooses pay-at-counter). (3) Payment webhook or cash confirmation moves it to BOOKED. (4) A BullMQ delayed job releases expired holds. (5) On cancel, the first waitlist entry for that doctor and day is notified and gets a hold.

**Payments.** Hide the provider behind a `PaymentProvider` interface; implement Razorpay. Server creates the order with the amount computed on the server (never trust client amounts). Verify the client signature on return **and** handle the `payment.captured` webhook with signature verification and idempotency by event id. Refund policy on cancellation: full refund more than 24 hours before, 50% between 2 and 24 hours, none under 2 hours, configurable. A reconcile job checks stale pending payments.

**Queue.** On check-in, issue the next token for that doctor and day. ETA = number of patients ahead x rolling average of that doctor's last 20 consultation durations (default to slot duration). Socket.IO rooms: `doctor:{id}:{date}` for staff and `appointment:{id}` for the patient. Emit on every status change. Reconnect safely and fetch state on connect.

**Auth.** Access token 15 minutes, kept in memory on the client; refresh token 7 days in an `httpOnly`, `secure`, `sameSite` cookie, stored hashed, **rotated on every refresh**, with reuse detection that revokes the whole family. Email verification and password reset via signed one-time tokens. Login rate limiting and lockout after repeated failures. Only patients can self-register; staff are created by an admin with a forced password change.

**Triage pipeline.** Input validation → red-flag keyword and pattern rules → if flagged, return emergency guidance immediately → else call the LLM with a strict system prompt and JSON schema → validate with Zod, retry once, fall back to a generic "please choose a General Physician" → never store free-text symptoms longer than needed; log only metadata. Put the LLM behind an interface so the provider can change.

**Prescription safety.** On save, compute warnings: patient allergy vs drug name or class, duplicate drug class within the same prescription, interaction table lookups. Warnings are advisory; the doctor can acknowledge and override, and the override is audited.

**Notifications.** Event-driven. Templates for booking confirmation, payment receipt, reminder 24 hours and 1 hour before, queue "you are next", cancellation, waitlist promotion, prescription ready. Channels: in-app and email; SMS/WhatsApp behind an interface with a mock implementation.

**Analytics.** Mongo aggregation pipelines with `$facet` and date bucketing; endpoints for revenue by day, appointments by status, peak-hour heatmap, doctor utilisation, no-show rate. No-show risk score = weighted heuristic from the patient's past no-show ratio, lead time between booking and slot, payment status (prepaid lowers risk), and time of day. Document the formula; do not claim it is machine learning.

### 3.9 API conventions

- Base path `/api/v1`. JSON envelope `{ success, data, meta }` and errors `{ success:false, error:{ code, message, details } }` with stable machine-readable codes.
- Zod validation on body, query and params through one middleware. Offset pagination with `page` and `limit` (max 100) plus total count; escape or avoid user-supplied regex (use text indexes or escaped prefix search).
- Idempotency-Key header on payment and booking creation.
- OpenAPI served at `/api/docs`. A Postman or Bruno collection exported to `docs/`.
- Health endpoints `/health` and `/ready`; graceful shutdown.

### 3.10 Security and quality bar

Helmet, strict CORS allow-list, rate limits per route group, NoSQL-injection sanitisation, request size limits, file upload type and size checks with virus-safe handling (images and PDFs only), secrets only from validated environment variables, no secrets in git, `.env.example` complete, dependency audit in CI, least-privilege RBAC with ownership checks, audit logging, PII never in logs.

The rebuild **must not** repeat these legacy flaws: string dates, duplicated appointment models, fee-based payment matching, regex from user input, client-trusted owner or doctor fields, JWT in localStorage, per-request joins over all appointments, multiple HTTP clients and toast libraries.

Code quality: strict TypeScript, no `any` without a comment, small functions, meaningful names, consistent error handling, no dead code, unit tests for services and integration tests for each route group. Target 70 percent or more coverage on the API services. Every phase ends with passing lint, typecheck and tests.

### 3.11 Standing Rules for the agent (apply to every phase)

1. **Plan first.** Before coding each phase, output a short plan (files, models, endpoints, risks) and wait for approval if anything is ambiguous.
2. Work **only** on the requested phase. Do not start the next one.
3. Never modify `legacy/`. Never invent features that contradict this spec; ask instead.
4. Commit in small steps using Conventional Commits. Never commit secrets.
5. Write tests with the code, not after. Run them and show the real output.
6. Update `README.md`, `docs/ARCHITECTURE.md` and add an ADR in `docs/adr/` for each significant decision (what, why, alternatives).
7. Finish each phase with: (a) summary of what was built, (b) how to run and manually verify, (c) the acceptance checklist with evidence, (d) known limitations, (e) suggested next step.
8. If a library or API is uncertain, check its current documentation instead of guessing.
9. Prefer boring, well-known patterns over clever ones. Explain trade-offs briefly in code comments only where non-obvious.

## 4. PHASE PROMPTS (save as docs/PHASES.md)

Use with: _"Execute Phase N from docs/PHASES.md. Follow docs/MASTER\_SPEC.md and the Standing Rules."_ Each phase lists Goal, Tasks, and an Acceptance checklist. Do one at a time.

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

- [ ] Analytics endpoints respond quickly on a seeded dataset of 50,000 appointments (provide a `pnpm seed:large` script and record timings in the README).
- [ ] Red-flag inputs never reach the LLM (tested with a spy on the provider).
- [ ] Invalid or malicious LLM output is rejected and the safe fallback is returned.

### Phase 10: IPD-lite bed board and teleconsultation (choose by remaining time)

**Goal:** broaden the system to a real hospital. Deliver **10A first**; do **10B** only if time allows.

**10A Bed management**

- Models and endpoints for wards, beds, admissions: admit (assign a free bed atomically), transfer, discharge (generates a discharge summary PDF and a final invoice including bed charges per day), bed status FREE, OCCUPIED, CLEANING.
- Admin and receptionist UI with a visual ward map (grid of bed tiles, colour-coded) updating in real time through sockets, and occupancy statistics.
- Tests: two simultaneous admissions to the same bed result in one success.

**10B Teleconsultation**

- Appointment type TELE: a WebRTC video room per appointment with signalling over Socket.IO, access only for the patient and the doctor within a window around the appointment time, mute, camera toggle and end call; encounter notes continue in the doctor's consultation screen. Use a public STUN server and document the TURN limitation. If WebRTC proves unstable, fall back to a signed link to a Jitsi room and explain the trade-off in an ADR.

**Acceptance**

- [ ] Bed board shows live changes across two browsers.
- [ ] (10B) Two browsers can complete a video call on localhost and unauthorised users are refused.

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

## 5. Resume, portfolio and interview kit

**Rule:** only write numbers you actually measured (test counts, coverage, load-test results, query timings). Replace every `[X]` below with your real number, or delete the claim.

**Project title for the resume**

MediCare 360: Full-Stack Hospital Management System (MongoDB, Express, React, Node.js, TypeScript, Socket.IO, Redis, Docker)

**Resume bullets (pick 4 to 5)**

- Designed and built a role-based hospital management platform (patient, doctor, receptionist, admin) with a pnpm monorepo, shared Zod schemas and a layered Express + Mongoose architecture; \[X\] REST endpoints documented with OpenAPI.
- Engineered a conflict-free booking engine using a MongoDB partial unique index, 5-minute slot holds and BullMQ expiry jobs; verified with a 50-way concurrent test that allows exactly one booking per slot.
- Implemented a real-time OPD queue with Socket.IO and Redis adapter that gives patients live position and estimated wait time computed from rolling consultation durations.
- Integrated Razorpay with server-computed amounts, signature verification, idempotent webhooks and a refund policy engine; generated PDF invoices and QR-verifiable prescriptions.
- Built a secure auth system with rotating refresh tokens, reuse detection, RBAC and an audit trail of patient-data access, following data-protection principles (consent, minimal data).
- Added an AI triage assistant with rule-based red-flag safeguards and schema-validated LLM output, plus an analytics dashboard (aggregation pipelines) handling \[X\] appointment records with \[X\] ms p95.
- Containerised with Docker, automated lint, typecheck, test and build with GitHub Actions, reached \[X\] percent test coverage, deployed on Vercel and Render.

**One-line pitch for interviews**

"I built a hospital system that removes double-booking and long waiting-room uncertainty: slots are protected by database constraints, patients see a live queue, and every access to medical data is audited."

**Questions you must be able to answer (practise aloud)**

1. Two patients click the same slot at the same time. What exactly happens in the database? (partial unique index, 409, hold expiry)
2. Why store dates in UTC and compute slots instead of storing slot strings?
3. Why are access tokens in memory and refresh tokens in httpOnly cookies? What is refresh-token reuse detection?
4. What if the payment webhook arrives twice, late, or before the redirect? (idempotency, order linkage, reconcile job)
5. How does the queue ETA work, and how does Socket.IO scale across two server instances? (Redis adapter)
6. Why the layered architecture and a shared Zod package? What would you change to move to microservices?
7. How did you make triage safe? Why is it not a diagnosis tool?
8. Which indexes did you add and how did you verify them with `explain`?
9. What would you do next? (HL7/FHIR export, ABHA integration, multi-branch tenancy, SMS/WhatsApp in production, ML-based no-show model)

**Demo script (3 minutes for recruiters)**

1. Open the landing page, use the triage assistant, and book a slot; show a second browser failing to take the same slot.
2. Pay with Razorpay test mode; show the invoice PDF.
3. Receptionist checks the patient in; the lobby display and the patient's phone update live.
4. Doctor consults, prescribes a drug that triggers an allergy warning, issues a QR-verified prescription.
5. Admin dashboard: revenue, heatmap, no-show risk, audit log.

Record this as a 2 to 3 minute video, link it at the top of the README and in your resume.

**Final checklist before applying**

- [ ] Live demo URL, GitHub link, demo video, architecture diagram in README
- [ ] Every resume number measured and reproducible
- [ ] You have read the diffs of all 12 phases and can explain any file
- [ ] `docs/LEARNING_LOG.md` filled in your own words
- [ ] Repo has clean commit history, CI badge, tagged release
