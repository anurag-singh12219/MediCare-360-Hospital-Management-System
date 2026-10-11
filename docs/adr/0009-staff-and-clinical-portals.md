# ADR 0009: Staff and Clinical Portals, Bed Management & RBAC Boundaries

## Status

Accepted

## Date

2026-10-11

## Context

MediCare 360 requires complete staff operational workspaces to support real-world hospital workflows across clinical consultation, reception desk operations, IPD bed occupancy, and administrative compliance:

1. **Doctor Consultation Workspace (`/portal/doctor`)**:
   - Outpatient consultation console featuring real-time queue boards, live ticket transitions (`Call Next`, `Start Consultation`, `Finish Consultation`, `Skip`, `Recall`).
   - Integrated clinical encounter workspace displaying patient demographics, emergency allergy alert boxes (e.g., Penicillin hypersensitivity in bright warning red), vitals entry (BP, Pulse, SpO2, Temperature, Weight), chief complaint, clinical examination findings, and provisional diagnosis.
   - **Digital Prescription Builder with Multi-Tier Safety Engine**:
     - Formulary search from `/api/v1/clinical/medicines`.
     - Live drug-drug interaction checker calling `/api/v1/clinical/interactions/check`.
     - Real-time allergy contraindication and duplicate therapeutic class detection.
     - Mandatory doctor override confirmation with clinical rationale if warnings are present.
     - Digital signoff generating a verifiable SHA-256 prescription hash with downloadable PDF.
   - Weekly availability rules editor and calendar leave planner.
   - OPD consultation analytics and earnings tracker.

2. **Receptionist OPD Desk (`/portal/reception`)**:
   - Fast patient search by name, phone, or appointment ID.
   - One-click Check-in button issuing atomic token numbers (`POST /api/v1/queue/check-in`) with immediate live queue synchronization.
   - **Counter Walk-In Registration Wizard**:
     - Demographics, attending specialist selection, and automated slot reservation (`POST /api/v1/appointments/walkin`).
     - Counter cash and POS card collection with atomic invoice issuance (`INV-YYYY-XXXXX`) and printable PDF tax receipt.
     - Instant auto-checkin issuing live queue tokens for walk-in patients.
   - Hospital OPD doctor roster monitoring duty hours and room assignments.

3. **Big-Screen Lobby Display Board (`/display/:departmentId` & `/display`)**:
   - High-contrast, full-screen kiosk interface specifically styled for waiting hall TV displays.
   - Large animated "NOW SERVING" glowing token card, OPD room number, and physician name.
   - "NEXT IN LINE" token queue grid.
   - Real-time Socket.IO synchronization on queue events with audio chime cues.

4. **Hospital Administration Portal (`/portal/admin`)**:
   - **Staff Management**: Personnel directory, role-based provisioning (Doctor, Receptionist, Admin) via `/api/v1/admin/users/staff`, and one-click account suspension/activation.
   - **IPD Bed & Ward Occupancy Map**:
     - Visual grid of hospital beds grouped by ward (General Ward A, ICU, Emergency Trauma, Deluxe Private).
     - Color-coded bed tiles: `FREE` (Emerald), `OCCUPIED` (Red with patient name), `CLEANING` (Blue sanitization).
     - Interactive modal to admit patients, mark beds for cleaning, and release beds with audit logging.
   - **Immutable Compliance Audit Inspector**:
     - Server-side paginated audit ledger (`GET /api/v1/audit`) with filters for action, resource type, actor, and date.
     - JSON diff inspector adhering to India's DPDP Act 2023 and NABH guidelines.
   - **Hospital System Settings**: Configuration for hospital branding, emergency helpline, default slot duration, GST percentage (18%), and cancellation refund cutoff policies.

5. **Strict Role-Based Access Control (RBAC)**:
   - Route and API enforcement ensuring receptionists cannot view audit logs or start encounters, patients cannot trigger staff check-in, and doctors cannot alter administrative user privileges.

## Decision

- Implement clean domain modules for beds (`/api/v1/beds`), audit queries (`/api/v1/audit`), admin users (`/api/v1/admin/users`), settings (`/api/v1/settings`), and department queue lobby feeds (`/api/v1/queue/department/:departmentId`).
- Use React 19 + TypeScript with strict `@typescript-eslint` rules (zero `any`, no unused locals).
- Guard routes on the client side with `<ProtectedRoute allowedRoles={[...]} />` and on the backend with Express middleware `requireRole(...)`.

## Consequences

### Positive

- Seamless end-to-end staff hospital experience from walk-in arrival to consultation sign-off.
- Real-time synchronization across doctor screens, reception desks, and waiting room TV monitors via Socket.IO.
- Strict audit trail ensuring all administrative and clinical actions are logged immutably.
- Zero TypeScript errors and full test coverage for staff portals and role boundaries.
