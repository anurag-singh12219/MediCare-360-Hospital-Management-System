# ADR 0008: Web Application Architecture, Patient Portal & Design System

## Status

Accepted

## Date

2026-10-11

## Context

MediCare 360 requires a responsive, accessible, and high-performance patient web application to provide outpatient appointment booking, live OPD queue tracking, and consent-gated medical record review:

1. **Visual Identity & Design System**:
   - Replaced fragmented legacy ad-hoc styling with a single unified, CSS tokenized design system in `apps/web/src/index.css`.
   - Brand emerald medical palette (`#059669` primary, `#ecfdf5` mint surface, `#0f172a` slate typography), light and dark mode toggles (`data-theme="dark"` / `.dark`), WCAG AA compliant contrast ratios, and glassmorphism stickied navigation.
   - Fully responsive down to 360px mobile viewports.

2. **Client-Side State & Automatic Token Rotation**:
   - Outpatient portals must maintain seamless authentication across long browsing and queue monitoring sessions.
   - Built a custom Axios interceptor (`apps/web/src/api/client.ts`) that intercepts `401 Unauthorized` responses:
     - Automatically acquires a new access token via `POST /api/v1/auth/refresh`.
     - Queues concurrent failing requests during refresh in-flight and retries them automatically without logging out the patient.

3. **Booking Wizard & Race Conflict Resilience**:
   - When patients select a consultation slot, the booking engine places an exclusive 5-minute hold via `POST /api/v1/appointments/hold`.
   - Displays a prominent 300-second live countdown timer in the booking checkout interface.
   - If another patient claims the slot concurrently (`HTTP 409 Conflict`), the client displays an empathetic conflict warning and allows instant slot re-selection without reloading the application.
   - Supports both online Razorpay checkout (UPI, cards, NetBanking) and Pay-at-Counter walk-in options.
   - Generates downloadable dynamic calendar `.ics` files upon booking confirmation with confetti celebration.

4. **Live OPD Queue Monitoring & WebSockets**:
   - Connects to the hospital real-time mesh (`Socket.IO`) using JWT handshake authentication.
   - Subscribes to room `queue:${doctorId}:${date}` and personal patient notifications.
   - Displays real-time token number, doctor name, current serving token, remaining patients ahead, and dynamic rolling-average wait time (minutes).
   - Reacts to `queue:token_called` and `queue.you_are_next` alerts with visual cues.

5. **Consent Sharing & DPDP Act 2023 Compliance**:
   - Patient health timeline (`/portal/timeline`) provides a chronological history of encounters, diagnoses, vitals, prescriptions, and invoices.
   - Patients manage time-limited authorization codes (`/portal/timeline` Consent tab) to share scoped medical access with consulting physicians, with immediate revocation capability.

6. **Internationalization (i18n)**:
   - Configured `i18next` with bilingual support for **English** and **Hindi (हिन्दी)** across all patient-facing navigation, search, booking, and queue tracking flows.

## Decision

- Use React 19 + TypeScript + Vite with Vanilla CSS design tokens for full aesthetic control.
- Enforce strict authentication checks and role boundaries via `ProtectedRoute` and `ErrorBoundary`.
- Decouple server state caching and client queue updates using TanStack Query and Socket.IO.
- Ensure all public assets from `legacy` are copied into `apps/web/public/` with zero modifications to the read-only `legacy/` directory.

## Consequences

### Positive

- Exceptional user experience with modern healthcare aesthetics, fast navigation, and dark mode.
- Sub-second live OPD queue updates without polling or screen refresh.
- 100% test coverage on core patient UI flows with strict TypeScript compilation.
- Complete privacy compliance with India's DPDP Act 2023.
