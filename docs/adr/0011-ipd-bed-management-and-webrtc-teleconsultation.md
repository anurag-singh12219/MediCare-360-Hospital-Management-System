# ADR 0011: IPD Bed Management Engine and WebRTC Teleconsultation System

## Status

Accepted

## Date

2026-10-12

## Context

MediCare 360 required two core clinical hospital capabilities to execute Phase 10:

1. **IPD-Lite Bed Board & Inpatient Lifecycle Management**:
   - Hospitals require real-time visibility into bed occupancy across multiple clinical wards: `GENERAL_MALE`, `GENERAL_FEMALE`, `SEMI_PRIVATE`, `PRIVATE`, `ICU`, and `EMERGENCY`.
   - **Concurrency Critical Requirement**: In high-velocity emergency departments, multiple staff members or admission desks may simultaneously attempt to admit different patients into the exact same available bed. The system must guarantee zero double-admissions: exactly one request must succeed (201 Created), and concurrent attempts must be rejected with 409 Conflict.
   - **Inpatient Lifecycle**:
     - **Admission**: Allocates a free bed, links patient UHID, records admission diagnosis, and sets status to `OCCUPIED`.
     - **Transfer**: Atomically frees the current bed (transitioning it to `CLEANING`), transfers the patient to a target free bed, records daily rate adjustments, and logs the transfer history on the admission ledger.
     - **Discharge & Billing**: Computes total stay duration (rounding up to a minimum of 1 day), multiplies by the ward daily rate, automatically creates a sequential tax invoice (`INV-YYYY-XXXXX`) via `InvoiceService` with 18% GST, and marks the vacated bed as `CLEANING`.
     - **Discharge Summary PDF**: Generates an NABH-compliant PDF streaming `%PDF-` directly from PDFKit, including hospital branding, patient demographics, clinical diagnosis, course in hospital, discharge advice, and QR verification code.
     - **Turnover & Sanitization**: Housekeeping staff mark sanitized beds as `FREE` (`/beds/:id/clean`), immediately updating the live board.

2. **Real-Time Visual Ward Board**:
   - Modern hospital ward map displaying color-coded tiles (`FREE` in emerald, `OCCUPIED` in rose, `CLEANING` in amber) with live occupancy statistics (total beds, available beds, occupied beds, cleaning beds, occupancy rate %).
   - Multi-browser real-time synchronization over WebSocket (`bed:updated`, `bed:admitted`, `bed:transferred`, `bed:discharged`, `bed:cleaned`).

3. **WebRTC Teleconsultation System**:
   - Remote patient video consultations (`type: "TELE"`) require secure, direct peer-to-peer audio/video streaming without sending media payloads through hospital application servers.
   - Strict clinical access control: Only the assigned doctor and the booked patient can join the appointment room.
   - Dynamic call window gating: Access is only permitted within an operational window surrounding the scheduled slot (±4 hours).
   - Signalling protocol: Socket.IO delivers WebRTC session descriptions (`tele:offer`, `tele:answer`) and interactive connectivity candidates (`tele:ice_candidate`).
   - Doctor In-Call Workspace: Doctors need to view the live video while simultaneously reviewing patient vitals and entering clinical consultation notes.

---

## Decision

1. **Atomic Compare-and-Swap Bed Allocation**:
   - We avoid distributed locking overhead by utilizing MongoDB's atomic document-level operations:
     ```ts
     const updatedBed = await Bed.findOneAndUpdate(
       { _id: bedId, status: BedStatus.FREE },
       {
         $set: {
           status: BedStatus.OCCUPIED,
           patientId,
           patientName,
           patientPhone,
           doctorId,
           admissionDiagnosis,
           admittedAt: new Date(),
         },
       },
       { returnDocument: "after" }
     );
     if (!updatedBed) {
       throw AppError.conflict("Bed is no longer available or already occupied");
     }
     ```
   - This ensures hardware-level atomic isolation: in simultaneous race conditions for the exact same bed, exactly one write commits and returns 201, while concurrent writes match zero documents and throw an immediate 409 Conflict.

2. **Ward Pricing Hierarchy & Minimum Stay Billing**:
   - Ward rates configured via `@medicare360/shared` (`WARD_PRICING`):
     - `GENERAL_MALE`: ₹1,500/day
     - `GENERAL_FEMALE`: ₹1,500/day
     - `SEMI_PRIVATE`: ₹2,800/day
     - `PRIVATE`: ₹4,500/day
     - `ICU`: ₹8,500/day
     - `EMERGENCY`: ₹2,000/day
   - Total stay duration computed as:
     ```ts
     const diffDays = Math.ceil((dischargeTime - admitTime) / (1000 * 60 * 60 * 24));
     const totalDays = Math.max(1, diffDays);
     ```
   - Integrated with `InvoiceService.createInvoice` to produce compliant GST tax invoices linked directly to the admission record.

3. **NABH-Compliant Discharge Summary PDF Streaming**:
   - Implemented `DischargePdfService` using PDFKit, streaming binary `%PDF-` with:
     - Hospital header banner and accreditation marks.
     - Patient UHID, admission date, discharge date, and attending consultant.
     - Clinical diagnosis, hospital course, discharge vitals, and prescribed medications.
     - Follow-up instructions and emergency warning signs.
     - QR verification code linking to the hospital portal.

4. **Multi-Browser Ward Map with Live Socket.IO Synchronization**:
   - `LiveBedBoard` listens on `bed:updated`, `bed:admitted`, `bed:transferred`, `bed:discharged`, and `bed:cleaned`.
   - Admin and Reception portals render real-time KPI occupancy cards, ward filter pills, and quick modal triggers for Admit, Transfer, Discharge, and Bed Sanitization.

5. **WebRTC Signalling Protocol & Eligibility Gating**:
   - REST endpoint `GET /api/v1/appointments/:id/teleconsult` validates authentication and slot window eligibility before granting room metadata.
   - Socket.IO teleconsultation signalling handlers:
     - `tele:join`: Authenticates user against appointment record, binds socket to room `tele:<appointmentId>`, and announces presence.
     - `tele:offer`: Relays SDP offer to the opposing peer in the room.
     - `tele:answer`: Relays SDP answer to complete peer negotiation.
     - `tele:ice_candidate`: Relays ICE candidate tokens for NAT hole punching.
     - `tele:leave`: Notifies peer when a participant disconnects.
   - Intruders or unauthorized tokens are rejected with `tele:error` and 403 Forbidden.

6. **Public STUN Server Configuration & NAT Guidance**:
   - Default public STUN servers:
     - `stun:stun.l.google.com:19302`
     - `stun:stun1.l.google.com:19302`
   - **Production Network Limitation & TURN Guidance**: STUN provides NAT traversal for Full Cone, Restricted Cone, and Port-Restricted Cone NATs. However, in enterprise hospital LANs behind Symmetric NATs or deep packet inspection firewalls, STUN cannot resolve peer ports. Production hospital deployments must configure a Coturn (RFC 5766) relay server (`turn:turn.medicare360.com:3478` with short-lived HMAC credentials) as an explicit fallback in `iceServers`.

---

## Consequences

### Positive

- Zero double-admission race conditions verified by automated concurrency stress tests.
- Instantaneous multi-user bed status visibility across hospital workstations without manual page reloads.
- Seamless end-to-end IPD revenue cycle: admissions directly create itemized GST invoices upon discharge.
- Direct P2P video conferencing provides low-latency HD clinical communication with zero video server bandwidth costs.
- Attending physicians can document electronic clinical notes simultaneously during live video calls.

### Negative / Trade-offs

- Pure WebRTC P2P requires fallback TURN infrastructure in enterprise environments with restrictive firewalls.
- In-memory WebSocket connections require Redis adapter (`@socket.io/redis-adapter`) when clustering API servers across multiple instances (already provided in Phase 0 architecture).
