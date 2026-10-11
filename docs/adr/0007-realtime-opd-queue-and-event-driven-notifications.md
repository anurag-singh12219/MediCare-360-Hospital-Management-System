# ADR 0007: Real-Time OPD Queue, WebSocket State Synchronization, and Event-Driven Notifications

## Status

Accepted

## Date

2026-10-11

## Context

Managing outpatient departments (OPD) in large hospitals requires an accurate, low-latency, and crash-resilient queue management and patient notification system:

1. **Live OPD Queue Concurrency & Token Issuance**:
   - Multiple receptionists and patients check in simultaneously during morning rush hours.
   - Token numbers must be strictly sequential, atomic, and gap-free per doctor per calendar day (e.g. Tokens 1, 2, 3...).
   - Collisions or duplicate tokens (e.g., two patients assigned Token 5) cause chaos in clinic waiting halls.
   - The system must enforce a compound unique constraint `{ doctorId: 1, date: 1, tokenNumber: 1 }` backed by atomic counter increments.

2. **Real-Time State Synchronization (Socket.IO + Redis Adapter)**:
   - When a doctor clicks "Call Next" or "Start Consultation", the doctor's consultation console, the patient's mobile queue view, and OPD waiting hall display monitors must synchronize in under 1 second without full-page reloads or polling.
   - Hospital deployments scale horizontally across multiple API instances. WebSockets must utilize `@socket.io/redis-adapter` for pub/sub message dissemination across nodes.
   - Room segregation is required to prevent cross-tenant/cross-doctor data leakage:
     - `doctor:${doctorId}`: Doctor-scoped queue events.
     - `patient:${patientId}`: Personal token updates and consultation alerts.
     - `queue:${doctorId}:${date}`: Public waiting room display boards.

3. **Privacy-Preserving Public Queue Status**:
   - Patients waiting in the cafeteria or parking lot need to check live wait times and position in queue via mobile links.
   - In accordance with the Digital Personal Data Protection Act (DPDP Act 2023), public status endpoints must expose only safe metrics (current token being served, patient's token, remaining patients ahead, estimated wait time in minutes) without leaking personally identifiable information (PII) such as patient names, phone numbers, or clinical notes.

4. **Estimated Wait Time (Dynamic Rolling Average)**:
   - Fixed static estimates (e.g., 15 mins/patient) deviate significantly in practice.
   - The queue engine computes a dynamic rolling average from the last 20 completed consultations for the specific doctor on that day (`avg(finishedAt - startedAt)`), falling back to doctor slot duration if no consultations have concluded yet.

5. **Multi-Channel Event-Driven Notifications**:
   - Domain events (such as `appointment.booked`, `appointment.cancelled`, `appointment.rescheduled`, `queue.called`, `queue.you_are_next`) trigger patient alerts across SMS, WhatsApp, and WebSockets.
   - Delivery must strictly honor patient opt-in channel preferences (`NotificationPreference`).
   - Appointment reminders (24-hour and 1-hour pre-appointment) must be tracked and idempotently scheduled, and automatically cancelled/rescheduled when appointments are cancelled or rescheduled to prevent erroneous notifications.

## Decision

### 1. Atomic Gap-Free Queue Token Generation

- Implemented in `QueueService.checkIn`:
  - Validates that the appointment exists, belongs to the doctor and date, and is not cancelled or already completed.
  - Queries `CounterService.getNextSequence("queue_${doctorId}_${date}")` which uses MongoDB atomic `$inc` with `upsert: true` and `returnDocument: "after"`.
  - Creates a `QueueTicket` document with status `WAITING` and compound unique index `{ doctorId: 1, date: 1, tokenNumber: 1 }`.
  - Updates the appointment status to `CHECKED_IN`.
  - Dispatches `queue.ticket_created` to the typed domain event bus `AppEventBus`.

### 2. State Machine Transitions & Reconnect Safety

- Defined queue ticket states: `WAITING` -> `CALLED` -> `IN_CONSULTATION` -> `COMPLETED`.
- Secondary states: `SKIPPED` -> `RECALLED` -> `IN_CONSULTATION`.
- Transition validations:
  - `callNext`: Updates ticket to `CALLED`, sets `calledAt`, emits `queue.called` and alerts the next patient `queue.you_are_next`.
  - `startConsultation`: Updates ticket to `IN_CONSULTATION`, sets `startedAt`, updates appointment status to `IN_CONSULT`.
  - `finishConsultation`: Updates ticket to `COMPLETED`, sets `finishedAt`, updates appointment status to `COMPLETED`. Recomputes rolling average duration.
  - `skipTicket`: Marks absent patients as `SKIPPED`, allowing the queue to proceed.
  - `recallTicket`: Allows re-calling skipped patients back to `WAITING`/`CALLED`.
- Sockets use JWT handshake authentication. Upon reconnection, clients re-join their rooms (`doctor:${doctorId}`, `patient:${patientId}`, `queue:${doctorId}:${date}`) and can request immediate state re-sync.

### 3. Dynamic Rolling Average Consultation Duration

- `QueueService.calculateEstimatedWaitTime`:
  - Fetches the last 20 `COMPLETED` queue tickets for that doctor on the given date where both `startedAt` and `finishedAt` are recorded.
  - Calculates average duration: `mean(finishedAt - startedAt)` in minutes.
  - If fewer than 1 consultation is completed, falls back to `doctor.slotDurationMin` (default: 15 minutes).
  - Multiplies the average duration by the number of tickets ahead (`status in [WAITING, CALLED]`).

### 4. Privacy-Preserving Public Queue Lookup

- Endpoint: `GET /api/v1/queue/:appointmentId`
- Requires no authentication or DPDP-violating inputs.
- Returns:
  ```json
  {
    "tokenNumber": 12,
    "status": "WAITING",
    "doctorName": "Dr. Aakash Verma",
    "departmentName": "Cardiology",
    "currentToken": 8,
    "patientsAhead": 3,
    "estimatedWaitMinutes": 45
  }
  ```
- Excludes patient names, phone numbers, diagnoses, or notes.

### 5. In-Process Domain Event Bus & Notification Engine

- `AppEventBus`: Strongly typed `EventEmitter` wrapper enforcing payload shapes for domain events (`appointment.booked`, `appointment.cancelled`, `appointment.rescheduled`, `queue.called`, `queue.you_are_next`).
- `NotificationService`: Subscribes to events, verifies patient channel preferences (`sms`, `whatsapp`, `inApp`), logs `Notification` records, and dispatches via provider adapters (`SmsProvider`, `WhatsAppProvider`, and Socket.IO `notify_patient`).
- `ReminderScheduler`: Periodically sweeps upcoming appointments at 24h and 1h intervals, ensuring reminders are dispatched only once per stage and cancelled when appointments change state.

## Consequences

### Positive

- Zero collision probability on OPD queue tokens under high concurrency.
- OPD waiting hall and doctor consultation consoles synchronize in sub-second time.
- Patient notifications respect individual communication channel preferences.
- Privacy compliance with DPDP 2023 for all public queue inquiries.

### Trade-Offs

- In development and test environments without Redis clustering, Socket.IO runs in standalone in-memory mode, which simplifies local testing while production enables `@socket.io/redis-adapter`.
