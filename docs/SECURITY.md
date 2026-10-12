# MediCare 360 - Security Specification & OWASP Hardening

This document outlines the security architecture, OWASP API Security Top 10 mitigations, data protection protocols, and Indian Digital Personal Data Protection (DPDP) Act 2023 compliance for MediCare 360.

---

## 1. OWASP API Security Top 10 (2023) Compliance Matrix

| Vulnerability                                                    | Attack Vector / Risk                                                                                                       | MediCare 360 Mitigation Architecture                                                                                                                                                                                                                                                                                    | Implementation Reference                                              |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **API1:2023 Broken Object Level Authorization (BOLA)**           | Manipulating resource IDs (e.g. `patientId`, `appointmentId`) to access another patient's medical records or appointments. | Strict object-level ownership checks in service layers. Patients can only query/mutate appointments, encounters, and prescriptions where `patient.userId == req.user.id`. Doctors can only access assigned appointments/encounters unless explicitly granted clinical consent. Admins have audited cross-tenant access. | `appointment.service.ts`, `clinical.service.ts`, `consent.service.ts` |
| **API2:2023 Broken Authentication**                              | Credential stuffing, weak password storage, token forgery or replay.                                                       | Argon2 / Bcrypt password hashing (work factor 12). Short-lived JWT access tokens (15m expiry) paired with single-use refresh tokens stored in Redis with cryptographic rotation. Revocation on logout. Explicit rate-limiting on auth endpoints.                                                                        | `authRateLimiter`, `auth.service.ts`, `token.service.ts`              |
| **API3:2023 Broken Object Property Level Authorization (BOPLA)** | Mass assignment or unauthorized parameter manipulation (e.g. modifying `paymentStatus`, `role`, or `fee`).                 | Strict Zod request body schemas stripping undeclared properties. Role-based DTOs ensure patients cannot self-assign verified status, roles, or payment settlements.                                                                                                                                                     | `validate.ts`, `@medicare360/shared` schemas                          |
| **API4:2023 Unrestricted Resource Consumption**                  | Denial of Service via endpoint flooding or large payload uploads.                                                          | Tiered Express Rate Limiting per route classification. Request size capped at 10MB. Pagination enforced on all list endpoints (max 50 items/page). Database connection pooling with circuit breakers.                                                                                                                   | `rateLimit.ts`, `app.ts`                                              |
| **API5:2023 Broken Function Level Authorization (BFLA)**         | Regular users executing administrative or clinical actions (e.g. `/api/v1/admin/users`, `/api/v1/clinical/encounters`).    | Multi-layered RBAC middleware (`requireRole(UserRole.ADMIN)`, `requireRole(UserRole.DOCTOR)`). Strict role checks executed before any controller handler.                                                                                                                                                               | `auth.ts`, `admin.routes.ts`, `clinical.routes.ts`                    |
| **API6:2023 Unrestricted Access to Sensitive Business Flows**    | Bot automated slot reservation or phantom appointment creation.                                                            | Slot locking via Redis distributed locks with 5-minute TTL (`HOLD` state). Strict booking rate limiter (60 holds/15m). IP and account velocity checks. Razorpay HMAC webhook verification prevents phantom payments.                                                                                                    | `appointment.service.ts`, `payment.service.ts`                        |
| **API7:2023 Server Side Request Forgery (SSRF)**                 | Exploiting webhooks or external image/pdf uploads.                                                                         | Internal IP ranges (127.0.0.1, 10.0.0.0/8, 172.16.0.0/12, 169.254.169.254) strictly forbidden for any client-supplied URLs. Static pre-configured Webhook secrets for Razorpay.                                                                                                                                         | `payment.service.ts`                                                  |
| **API8:2023 Security Misconfiguration**                          | Unpatched dependencies, default credentials, verbose error stack leaks, missing HTTP security headers.                     | Helmet security headers enabled (CSP, HSTS, X-Frame-Options, X-Content-Type-Options). Centralized `errorHandler` suppresses internal stack traces in `production` mode, emitting structured error codes only.                                                                                                           | `errorHandler.ts`, `app.ts`, `nginx.conf`                             |
| **API9:2023 Improper Inventory Management**                      | Zombie or shadow API endpoints without authentication or tracking.                                                         | Single authoritative `/api/v1` version prefix. Complete OpenAPI 3.0 specification auto-generated and served at `/api/docs`. Real-time Prometheus metrics track every route invocation.                                                                                                                                  | `swagger.ts`, `metrics.service.ts`                                    |
| **API10:2023 Unsafe Consumption of APIs**                        | Blindly trusting 3rd-party webhook payloads or external medical AI APIs.                                                   | Razorpay signature verification with SHA256 HMAC timing-safe equal comparison. Gemini Medical Triage responses validated through strict Zod structured schemas with defensive fallbacks.                                                                                                                                | `triage.service.ts`, `payment.service.ts`                             |

---

## 2. Rate Limiting Strategy

| Route Category           | Target Endpoints                                 | Limit (Production) | Window  | Justification                                                      |
| ------------------------ | ------------------------------------------------ | ------------------ | ------- | ------------------------------------------------------------------ |
| **Authentication**       | `/auth/login`, `/auth/register`, `/auth/refresh` | 10 requests        | 15 mins | Prevents brute force credential attacks and token stuffing.        |
| **Slot Booking & Holds** | `/appointments/hold`, `/appointments/walkin`     | 60 requests        | 15 mins | Prevents denial-of-inventory attacks on doctor calendar slots.     |
| **Payment Transactions** | `/payments/create-order`, `/payments/verify`     | 60 requests        | 15 mins | Mitigates card testing, payment manipulation, and replay attempts. |
| **AI Triage Engine**     | `/triage/analyze`                                | 30 requests        | 15 mins | Prevents abuse of upstream LLM tokens and API rate quotas.         |
| **General API**          | `/api/v1/*`                                      | 600 requests       | 15 mins | Baseline protection against scraping, polling loops, and DDoS.     |

---

## 3. Sensitive Log Redaction & PII Masking

To comply with HIPAA principles and DPDP 2023, the Pino logging engine (`apps/api/src/config/logger.ts`) implements automated redaction on all sensitive parameters across HTTP headers and body payloads:

- `req.headers.authorization`
- `req.headers.cookie`
- `req.body.password`
- `req.body.confirmPassword`
- `req.body.token`
- `req.body.refreshToken`
- `req.body.panCard`
- `req.body.aadhaar`
- `req.body.cvv`

---

## 4. Digital Personal Data Protection (DPDP) Act 2023 Compliance

MediCare 360 is engineered to adhere to Indian healthcare data governance norms:

1. **Explicit Clinical Consent Architecture (`Consent` Model)**:
   - Access to patient EHR/EMR requires active consent grants (`ACTIVE`, `EXPIRED`, `REVOKED`).
   - Doctors cannot inspect historical lab reports or past prescriptions without patient approval.
2. **Right to Erasure & Data Minimization**:
   - Soft-delete paradigms combined with patient account anonymization endpoints.
   - PII fields stored separately from clinical vitals.
3. **Data Integrity & Prescription Non-Repudiation**:
   - All finalized prescriptions generate an SHA-256 cryptographic verification hash (`verificationHash`) binding doctor ID, patient UHID, timestamp, and prescribed drug items.
   - Any tampering invalidates the generated PDF QR code.

---

## 5. Container & Runtime Hardening

- **Docker Non-Root Execution**: Both API and Web containers run under unprivileged system users (`USER node` and `nginx`).
- **Nginx SPA Hardening**: Includes `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and client gzip compression.
- **Correlation ID Tracking**: Every HTTP request receives an `x-correlation-id` header (or generates an RFC4122 UUID v4) propagated across database logs and client error responses.
