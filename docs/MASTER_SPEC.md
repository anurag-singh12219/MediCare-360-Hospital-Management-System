# MediCare 360 – Master Specification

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
- **patients:** userId, dob, gender, bloodGroup, allergies[], chronicConditions[], emergencyContact, abhaId (optional).
- **doctors:** userId, departmentId, specialization, qualifications, experienceYears, consultationFee, languages[], bio, slotDurationMin, rating aggregate, text index on name, specialization and bio.
- **departments:** name, slug, description, icon.
- **availabilityRules:** doctorId, weekday, startTime, endTime, mode (IN_PERSON or TELE); **leaves:** doctorId, fromDate, toDate, reason. Slots are _computed_ from rules minus leaves minus booked appointments; they are not stored as strings.
- **appointments:** patientId, doctorId, type (CONSULT, PACKAGE, TELE, FOLLOWUP), packageId, startAt (UTC Date), endAt, status (HELD, BOOKED, CHECKED_IN, IN_CONSULT, COMPLETED, CANCELLED, NO_SHOW, RESCHEDULED), source (ONLINE, WALKIN), holdExpiresAt, noShowRisk, createdBy. **Partial unique index** on `{doctorId, startAt}` where status is in `[HELD, BOOKED, CHECKED_IN, IN_CONSULT]`. This is what makes double booking impossible.
- **waitlist:** patientId, doctorId, date, status, createdAt.
- **queueTickets:** appointmentId, doctorId, date, tokenNumber, status (WAITING, CALLED, IN_CONSULT, DONE, SKIPPED), calledAt, startedAt, finishedAt. Unique on `{doctorId, date, tokenNumber}`.
- **encounters:** appointmentId, patientId, doctorId, vitals{bp, pulse, temp, spo2, weight}, complaints, diagnosis[], notes, followUpDate.
- **prescriptions:** encounterId, items[{medicineId, dose, frequency, durationDays, instructions}], warnings[], verificationHash, pdfUrl.
- **medicines:** name, genericName, drugClass, form, strength (seeded catalogue); **interactions:** drugClassA, drugClassB, severity, note.
- **records:** patientId, type (REPORT, SCAN, OTHER), fileUrl, uploadedBy, tags.
- **consents:** patientId, grantedToDoctorId or code, recordIds[], expiresAt, revokedAt.
- **packages:** name, description, price, instructions[], departmentId, active (replaces legacy Service).
- **invoices:** number (sequential, unique), appointmentId or admissionId, lineItems[], tax, total, status; **payments:** invoiceId, provider, providerOrderId, providerPaymentId (unique, sparse), amount, status, rawEventId, paidAt.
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
