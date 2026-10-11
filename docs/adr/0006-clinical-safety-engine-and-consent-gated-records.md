# ADR 0006: Clinical Safety Engine, Digital Prescriptions, and Consent-Gated Access

## Status

Accepted

## Date

2026-10-11

## Context

A clinical management system handling electronic prescriptions and medical records operates under strict patient safety standards and privacy compliance (specifically India's Digital Personal Data Protection Act / DPDP 2023):

1. **Clinical Decision Support & Prescription Safety**:
   - Prescribing contraindicated drugs, overlapping medication classes (e.g. prescribing two NSAIDs like Ibuprofen and Naproxen), or known drug-drug interactions (e.g. Beta-Blockers + Calcium Channel Blockers causing severe bradycardia) causes severe adverse patient events.
   - The safety engine must detect:
     - Documented patient allergies (e.g. penicillin allergy vs Amoxicillin prescription).
     - Duplicate therapeutic drug classes within the same prescription.
     - Pairwise drug-drug interactions from an interactions matrix.
   - Clinical safety warnings must block saving by default, unless the physician explicitly supplies `overrideAcknowledged: true` along with an audited `overrideReason`.
2. **Prescription Integrity & Anti-Counterfeiting**:
   - Paper prescriptions or unauthenticated digital PDFs can be modified or forged.
   - Digital prescriptions require a deterministic cryptographic SHA-256 verification hash and an embedded QR code linking to `/verify/prescription/:hash`.
   - **DPDP Act Principle (Data Minimization & Privacy)**: The public verification URL must confirm prescription authenticity (doctor name, department, date issued, and validity status) without exposing patient personal data, medical diagnoses, or medication lists to unauthenticated viewers.
3. **Consent-Gated Access & Patient Privacy**:
   - Outpatient records and medical histories must be strictly confidential.
   - A consulting doctor must **never** be permitted to browse unassigned patients' medical histories.
   - Access to patient records and the unified timeline is strictly gated:
     - The patient themselves can view their records.
     - Hospital administrators can view for operational needs.
     - A doctor can **only** view if:
       1. They have an active or historical appointment relationship with the patient, OR
       2. The patient explicitly created an active, unexpired, and unrevoked `Consent` grant (with scoped access code or doctor assignment).
     - Revoked or expired consent grants return `403 Forbidden`.
4. **Mandatory Audit Logging**:
   - Every read of a patient's medical timeline and every prescription override must be logged to `AuditLog` (recording actor ID, role, action, resource, IP, user-agent, and diff).

## Decision

### 1. In-Memory Multi-Tier Safety Engine

Implemented in `PrescriptionService.checkSafety`:

- Resolves each prescription item against the `Medicine` catalogue by ID or name/generic matching.
- **Tier 1 (Allergy Cross-Check)**: Compares patient allergies against drug name, generic name, and drug class (including aminopenicillins for penicillin allergies). Returns severity `CONTRAINDICATED`.
- **Tier 2 (Duplicate Therapeutic Class)**: Detects when multiple prescribed drugs belong to the same pharmacological class. Returns severity `MAJOR`.
- **Tier 3 (Drug-Drug Interactions)**: Queries pairwise drug classes against the `Interaction` table. Returns severity (`CONTRAINDICATED`, `MAJOR`, `MODERATE`, `MINOR`) and the clinical warning note.
- If warnings exist and `!overrideAcknowledged`, the API rejects with `400 Bad Request` and error code `SAFETY_WARNINGS_DETECTED`.
- If `overrideAcknowledged === true`, the override is accepted and immediately written to `AuditLog` (`action: "PRESCRIPTION_OVERRIDE"`).

### 2. Digital Prescription PDF with Public Verification QR

Implemented in `PrescriptionPdfService`:

- Generates a streaming PDF document in memory using `pdfkit` and `qrcode` with hospital branding, physician details, patient summary, vitals, diagnosis, and Rx table.
- Generates a unique SHA-256 hash `verificationHash` stored on the prescription document.
- Mounts public endpoint `GET /api/v1/verify/prescription/:hash`:
  - Authentic hash: returns `{ valid: true, doctorName, specialization, issuedAt, status: "VALID" }`.
  - Tampered hash: returns `{ valid: false, message: "Invalid or nonexistent prescription" }`.
  - Zero patient PII or medications leaked in the public verification response.

### 3. Unified Patient Timeline with Dual-Gate Access Control

Implemented in `RecordService.getPatientTimeline` and `ConsentService`:

- Aggregates appointments, consultation encounters, prescriptions, and medical records sorted descending by timestamp.
- **Access Rule**:
  - `PATIENT`: Verified ownership (`patient.userId === req.user.userId`).
  - `ADMIN`: Global access.
  - `DOCTOR`: Calls `ConsentService.checkDoctorAccess(doctorId, patientId)`. Checks:
    1. Active appointment relationship: `Appointment.exists({ doctorId, patientId, status: { $in: ["BOOKED", "CHECKED_IN", "IN_CONSULT", "COMPLETED"] } })`.
    2. Valid consent grant: `Consent.findOne({ patientId, grantedToDoctorId: doctorId, revokedAt: null, expiresAt: { $gt: new Date() } })`.
    - If neither matches, throws `AppError.forbidden("Access denied...")`.
- Writes `AuditLog` (`action: "PATIENT_TIMELINE_VIEWED"`) on every read.

## Consequences

- **Safety**: Unintentional prescribing of contraindicated medicines or overlapping classes is prevented at the API boundary.
- **Compliance**: DPDP-compliant consent sharing enables patients to securely grant and revoke second-opinion access to doctors.
- **Security**: Strict zero-trust relationship and consent enforcement prevents unauthorized cross-doctor browsing of patient files.
- **Authenticity**: Prescriptions cannot be forged or tampered with without invalidating the verification QR code.
