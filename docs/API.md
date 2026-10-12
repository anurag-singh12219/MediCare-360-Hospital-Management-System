# MediCare 360 - REST API Reference (v1.0.0)

Base URL: `http://localhost:4000/api/v1`  
Interactive Swagger / OpenAPI 3.0 Documentation: `http://localhost:4000/api/docs`  
Prometheus Metrics: `http://localhost:4000/metrics`

---

## 1. Authentication & Security Endpoints

| Method | Endpoint         | Access        | Description                                                        |
| ------ | ---------------- | ------------- | ------------------------------------------------------------------ |
| `POST` | `/auth/register` | Public        | Register new patient account. Returns JWT access & refresh tokens. |
| `POST` | `/auth/login`    | Public        | Authenticate user with email and password.                         |
| `POST` | `/auth/refresh`  | Public        | Rotate refresh token and issue new 15m access token.               |
| `POST` | `/auth/logout`   | Authenticated | Revoke refresh token in Redis and clear session cookies.           |
| `GET`  | `/auth/me`       | Authenticated | Retrieve profile details of authenticated user.                    |

---

## 2. Doctors & Availability Engine

| Method | Endpoint                    | Access         | Description                                                                |
| ------ | --------------------------- | -------------- | -------------------------------------------------------------------------- |
| `GET`  | `/doctors`                  | Public         | Search and filter doctors by department, experience, fee, rating.          |
| `GET`  | `/doctors/:id`              | Public         | Retrieve detailed doctor profile with qualifications and bio.              |
| `GET`  | `/doctors/:id/slots`        | Public         | Generate dynamic calendar slots for a specified date (`?date=YYYY-MM-DD`). |
| `GET`  | `/doctors/me`               | Doctor         | Get authenticated doctor's profile and settings.                           |
| `PUT`  | `/doctors/:id/availability` | Doctor / Admin | Configure weekly schedule, slot durations, and break intervals.            |
| `POST` | `/doctors/:id/leaves`       | Doctor / Admin | Register doctor leave dates and automatically block slots.                 |

---

## 3. Appointments & Slot Locks

| Method  | Endpoint                   | Access               | Description                                                       |
| ------- | -------------------------- | -------------------- | ----------------------------------------------------------------- |
| `POST`  | `/appointments/hold`       | Patient              | Acquire a temporary 5-minute Redis distributed lock on a slot.    |
| `POST`  | `/appointments/confirm`    | Patient              | Confirm held appointment after payment or insurance verification. |
| `POST`  | `/appointments/walkin`     | Receptionist / Admin | Create walk-in appointment and immediately issue queue token.     |
| `GET`   | `/appointments/my`         | Patient              | List appointments booked by current authenticated patient.        |
| `GET`   | `/appointments/:id`        | Authenticated        | Retrieve specific appointment details and status.                 |
| `PATCH` | `/appointments/:id/cancel` | Authenticated        | Cancel appointment with cancellation audit note.                  |

---

## 4. Payments & Billing

| Method | Endpoint                 | Access          | Description                                                        |
| ------ | ------------------------ | --------------- | ------------------------------------------------------------------ |
| `POST` | `/payments/create-order` | Authenticated   | Initialize Razorpay order with currency INR and receipt reference. |
| `POST` | `/payments/verify`       | Authenticated   | Verify SHA256 HMAC signature of Razorpay checkout payment.         |
| `POST` | `/payments/webhook`      | Public (Signed) | Process Razorpay webhook events (`payment.captured`, `failed`).    |

---

## 5. Live Queue & Lobby Management

| Method  | Endpoint                     | Access         | Description                                                          |
| ------- | ---------------------------- | -------------- | -------------------------------------------------------------------- |
| `GET`   | `/queue/live/:departmentId?` | Public         | Fetch current active queue tickets, called tokens, and wait times.   |
| `POST`  | `/queue/call-next`           | Doctor / Staff | Call next waiting ticket in line for the doctor's consultation room. |
| `PATCH` | `/queue/:ticketId/status`    | Doctor / Staff | Transition ticket (`IN_CONSULT`, `DONE`, `SKIPPED`).                 |

---

## 6. Inpatient Bed Management

| Method | Endpoint          | Access               | Description                                                                  |
| ------ | ----------------- | -------------------- | ---------------------------------------------------------------------------- |
| `GET`  | `/beds`           | Authenticated        | List all hospital beds grouped by ward (`ICU`, `HDU`, `General`, `Private`). |
| `POST` | `/beds/admit`     | Receptionist / Admin | Admit patient to an available bed with doctor assignment.                    |
| `POST` | `/beds/discharge` | Receptionist / Admin | Discharge patient, update bed status to `CLEANING`, generate bed bill.       |

---

## 7. Clinical EMR, Encounters & Prescriptions

| Method | Endpoint                          | Access        | Description                                                                   |
| ------ | --------------------------------- | ------------- | ----------------------------------------------------------------------------- |
| `POST` | `/clinical/encounters`            | Doctor        | Record patient consultation encounter with vitals, complaints, and diagnosis. |
| `POST` | `/clinical/prescriptions`         | Doctor        | Generate signed digital prescription with drug interaction safety checks.     |
| `GET`  | `/clinical/prescriptions/:id/pdf` | Authenticated | Download cryptographic, QR-verified PDF prescription.                         |
| `POST` | `/clinical/consent`               | Patient       | Grant clinical record viewing consent to a doctor or department.              |

---

## 8. AI Emergency Triage (Phase 9)

| Method | Endpoint          | Access | Description                                                              |
| ------ | ----------------- | ------ | ------------------------------------------------------------------------ |
| `POST` | `/triage/analyze` | Public | Analyze symptoms via Gemini medical engine (Emergency, Urgent, Routine). |

---

## 9. Observability & System Liveness

| Method | Endpoint   | Access | Description                                                                 |
| ------ | ---------- | ------ | --------------------------------------------------------------------------- |
| `GET`  | `/health`  | Public | Lightweight liveness check returning uptime and status.                     |
| `GET`  | `/ready`   | Public | Deep readiness check evaluating active MongoDB and Redis connectivity.      |
| `GET`  | `/metrics` | Public | Prometheus formatted metrics (`http_requests_total`, latencies, active WS). |
