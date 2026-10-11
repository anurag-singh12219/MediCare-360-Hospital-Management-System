# ADR 0004: Conflict-Free Booking Engine, State Machine, and Idempotent Payments

## Status

Accepted

## Date

2026-10-11

## Context

In hospital outpatient scheduling, race conditions and inconsistent payment states are the most common source of patient frustration and administrative failures:

1. **Concurrent Double-Booking Races**: Multiple patients or desk receptionists simultaneously attempt to book the exact same doctor time slot (e.g., Doctor Dr. Priya Sharma on Monday at 09:00 IST). In high-volume outpatient clinics, a naive "check-if-available then insert" approach suffers from Time-Of-Check to Time-Of-Use (TOCTOU) race conditions, resulting in duplicate bookings.
2. **Abandoned Checkout Stalls (Hold Locking)**: When a patient selects a slot and proceeds to payment, the slot must be temporarily reserved (held) so others do not snatch it while the patient completes 3D Secure / OTP authorization. However, if the patient abandons their cart, closes the browser, or network drops, slots must not remain permanently locked.
3. **State Machine Invariants**: Appointments must traverse a deterministic lifecycle:
   `HELD` -> `BOOKED` -> `CHECKED_IN` -> `IN_CONSULT` -> `COMPLETED`
   or terminal states `CANCELLED`, `NO_SHOW`, `EXPIRED`. Invalid transitions (e.g. attempting to cancel an already completed appointment or checking into an expired hold) corrupt billing and queue logic.
4. **Payment Idempotency & Webhook Security**: Payment gateways (Razorpay) deliver webhook notifications asynchronously (e.g. `payment.captured`, `refund.processed`). Webhooks can be retried multiple times or delivered out-of-order due to network retries. Processing the same webhook twice could record multiple ledger entries or cause double refunds. Additionally, attackers may attempt to replay recorded webhooks or forge signatures.
5. **Fair Refund Policy**: Cancellation refunds must automatically compute according to hospital policy based on remaining lead time before `startAt`:
   - > 24 hours prior to appointment: 100% refund.
   - 2 to 24 hours prior: 50% refund (cancellation fee retained).
   - < 2 hours prior or post-appointment: 0% refund.

## Decision

### 1. MongoDB Partial Unique Index as the Ultimate Source of Truth

To guarantee conflict-free reservations across distributed worker instances without fragile distributed distributed locks:

- We created a MongoDB partial unique index on the `Appointment` collection:
  ```typescript
  AppointmentSchema.index(
    { doctorId: 1, startAt: 1 },
    {
      unique: true,
      partialFilterExpression: {
        status: { $in: ["HELD", "BOOKED", "CHECKED_IN", "IN_CONSULT"] },
      },
    }
  );
  ```
- **Atomicity**: When 50 concurrent requests simultaneously attempt to reserve the same `(doctorId, startAt)`, MongoDB's storage engine guarantees that exactly one document write succeeds. The remaining 49 concurrent writes are rejected immediately with MongoDB duplicate key error code `11000`.
- **Error Translation**: The application catches `11000` errors and maps them to HTTP 409 Conflict with code `SLOT_ALREADY_BOOKED` and a user-friendly message: `"This time slot has just been reserved by another patient. Please select an alternate slot."`
- **Reusability of Released Slots**: When an appointment transitions to `CANCELLED`, `NO_SHOW`, or `EXPIRED`, it falls outside the `partialFilterExpression`, immediately making that `(doctorId, startAt)` eligible for new reservations without deleting the historical audit record.

### 2. 5-Minute Atomic Slot Holds and Periodic Expiry Sweeper

- When a patient selects an available slot, `POST /api/v1/appointments/hold` generates an appointment with status `HELD` and `holdExpiresAt = now + 5 minutes`.
- The patient receives an `orderId` to complete payment.
- If payment succeeds within 5 minutes, the appointment atomically transitions to `BOOKED`.
- A background sweeper (`HoldExpiryService`) runs periodically every 60 seconds (as well as on-demand):
  - Queries all appointments matching `{ status: 'HELD', holdExpiresAt: { $lt: new Date() } }`.
  - Atomically marks them `EXPIRED` in bulk.
  - Clears the Redis slot cache for all affected doctors (`CacheService.del(slots:{doctorId}:*)`).
  - Evaluates patient waitlists for that doctor and date, triggering automatic notification to next-in-line patients.

### 3. Strict State Machine Validation

- `AppointmentService` enforces a strict valid transition matrix:
  ```typescript
  const VALID_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
    HELD: ["BOOKED", "EXPIRED", "CANCELLED"],
    BOOKED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
    CHECKED_IN: ["IN_CONSULT", "CANCELLED", "NO_SHOW"],
    IN_CONSULT: ["COMPLETED", "CANCELLED"],
    COMPLETED: [],
    CANCELLED: [],
    NO_SHOW: [],
    EXPIRED: [],
  };
  ```
- Any unauthorized or invalid transition throws HTTP 400 Bad Request with code `INVALID_STATE_TRANSITION`.

### 4. Idempotent Payment Webhook Processing & HMAC SHA256 Verification

- All Razorpay webhooks received at `POST /api/v1/payments/webhook` require:
  1. Valid HMAC SHA256 signature verification matching `x-razorpay-signature` against raw payload and `RAZORPAY_WEBHOOK_SECRET`.
  2. Idempotency ledger check in `ProcessedWebhook` collection. If the webhook ID has already been processed, the service immediately returns HTTP 200 `{ status: 'already_processed' }` without re-executing business logic.
  3. When `payment.captured` event arrives, the associated `Payment` status is set to `PAID` and appointment transitions from `HELD` to `BOOKED`.
  4. In non-production/development mode where mock payments are enabled (`MOCK_PAYMENTS=true`), a simulated payment verification endpoint allows rapid testing without real credit card credentials.

### 5. Tiered Automated Refund Calculation

- When a patient or receptionist cancels an appointment:
  - Time delta `hoursUntil = (appointment.startAt - now) / 3,600,000` is computed.
  - If `hoursUntil >= 24`: `refundPercent = 100%`.
  - If `2 <= hoursUntil < 24`: `refundPercent = 50%`.
  - If `hoursUntil < 2`: `refundPercent = 0%`.
- If a paid `Payment` record exists and `refundPercent > 0`, `PaymentGatewayService.refundPayment(payment.gatewayPaymentId, refundAmount)` is executed, updating the payment record to `REFUNDED` (or `PARTIALLY_REFUNDED`).

## Consequences

### Positive

- **Zero Overbooking**: Impossible to double-book any slot under arbitrarily high concurrency (verified via 50-way concurrent race tests).
- **Graceful Concurrency Degradation**: Losers of race conditions receive immediate 409 responses and slot refresh prompts instead of deadlocks or silent errors.
- **Financial Integrity**: Webhook replay immunity and HMAC validation prevent double-credits, replay attacks, or fraudulent capture events.
- **Fair Seat Utilization**: 5-minute hold timeout prevents abandoned reservations from choking doctor availability.
- **Auditability**: Appointments are never hard-deleted; expired and cancelled records remain in DB for historical reporting and waitlist analytics.
