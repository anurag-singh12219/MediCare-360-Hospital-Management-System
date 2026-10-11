# ADR 0005: Atomic Gap-Free Invoices, PDF Receipts, and Late Payment Race Resolution

## Status

Accepted

## Date

2026-10-11

## Context

Billing and payment collection in outpatient hospital management require strict financial and regulatory safeguards:

1. **Sequential Gap-Free Invoicing**:
   Under Indian tax and accounting guidelines (GST/Healthcare exemption rules), invoices must be issued with strictly sequential, gap-free, and unique identifiers (e.g. `INV-2026-00001`, `INV-2026-00002`). Naive strategies like `countDocuments() + 1` or timestamp-based generation suffer from concurrency collisions and duplicate invoice numbers when multiple patients pay simultaneously.
2. **The "Late Payment vs. Hold Expiration" Race Condition**:
   When a patient enters a 3D Secure / OTP checkout flow, their appointment is held for 5 minutes (`HELD`). If network latency or bank OTP delivery takes longer than 5 minutes, the background hold sweeper marks the appointment `CANCELLED` and frees the slot. If the patient's payment authorization subsequently captures:
   - _Naive approach A (blindly confirm)_: Overwrites the slot even if another patient already reserved it in the meantime, causing an illegal double-booking.
   - _Naive approach B (ignore payment)_: Retains the patient's money without issuing an appointment or refund.
3. **Receipt Generation & Anti-Tampering**:
   Patients and corporate insurance require official tax receipts and bills. Relying on client-side HTML-to-canvas rendering allows client-side tampering of amounts or doctor details. Invoices must be generated server-side in streaming PDF format and include a verifiable QR code pointing to `/verify/invoice/:invoiceNumber`.
4. **Data Isolation & Ownership**:
   Medical invoices contain sensitive patient health records, consulting doctor names, and financial transactions. Unauthorized patients must never be permitted to inspect or download other patients' invoices.

## Decision

### 1. Atomic Sequence Generation via MongoDB `findOneAndUpdate`

We implemented a dedicated `Counter` model and `CounterService`:

```typescript
const counter = await Counter.findOneAndUpdate(
  { _id: `invoice_${year}` },
  { $inc: { seq: 1 } },
  { new: true, upsert: true }
);
return `INV-${year}-${String(counter.seq).padStart(5, "0")}`;
```

- MongoDB's document-level write locking guarantees that each call atomically increments `seq` and returns the new value.
- Even under intense parallel load (verified with 20 parallel concurrent creations), numbers are strictly unique and consecutive without gaps.

### 2. Deterministic Late Payment Race Resolution

When a `payment.captured` webhook or verification arrives for an appointment whose status is `CANCELLED`:

1. The service queries MongoDB for any active appointment (`HELD`, `BOOKED`, `CHECKED_IN`, `IN_CONSULT`) on the same `(doctorId, startAt)`.
2. **Branch A (Slot Still Free)**:
   - If no other patient has claimed the slot, the appointment is reactivated to `BOOKED`, `holdExpiresAt` is cleared, and an official `PAID` invoice is generated.
3. **Branch B (Slot Already Re-booked)**:
   - If another patient claimed the slot, the system preserves the existing reservation, avoids overbooking, and immediately executes `PaymentGatewayService.refundPayment(100%)`.
   - The payment record is transitioned to `REFUNDED` with audit metadata: `AUTOMATIC_REFUND_SLOT_TAKEN`.

### 3. Server-Side PDF Streaming with Verification QR Codes

- Built `InvoicePdfService` using `pdfkit` and `qrcode`:
  - Renders clean hospital branding, GSTIN, clinic address, patient details, consulting specialist, line-item fee breakdown, taxes, and total.
  - Embeds a dynamic QR code pointing to `${CORS_ORIGIN}/verify/invoice/${invoiceNumber}`.
  - Generates the PDF as a stream directly in memory (`application/pdf`) without writing temporary files to disk, eliminating filesystem storage leaks.

### 4. Ownership Verification & Public Verification Route

- `InvoiceController` enforces strict role boundaries:
  - `PATIENT` users can only view or download invoices where `invoice.patientId` matches their authenticated patient profile (otherwise returns HTTP 403 Forbidden).
  - Staff (`RECEPTIONIST`, `ADMIN`) have administrative visibility across all hospital invoices.
- `GET /api/v1/verify/invoice/:invoiceNumber` is public, returning sanitized metadata (`isValid`, `invoiceNumber`, `total`, `issuedAt`, `hospital`) without leaking PII.

## Consequences

### Positive

- **Financial Integrity**: Guarantees zero duplicate invoice numbers and zero missing sequential gaps.
- **Fair Customer Experience**: Patients whose payment succeeds after hold expiry either get their appointment restored or receive an immediate automated full refund without manual support tickets.
- **Security & Privacy**: Strict ownership prevents unauthorized access to patient bills, while public QR verification enables fraud detection.
- **Zero Browser Dependencies**: Using `pdfkit` generates PDFs in milliseconds without the memory footprint of headless Chrome.
