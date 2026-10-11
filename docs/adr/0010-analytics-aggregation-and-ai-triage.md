# ADR 0010: Analytics Aggregation Engine and Clinical AI Triage Module

## Status

Accepted

## Date

2026-10-12

## Context

MediCare 360 required two enterprise hospital capabilities to complete Phase 9:

1. **Executive Hospital Analytics Aggregation Engine**:
   - Executive decision-makers and medical superintendents need real-time operational oversight across financial health, OPD bottlenecks, clinical capacity, and appointment adherence.
   - Core metrics require high-performance aggregation across thousands of documents without table-locking or slow in-memory filtering:
     - Daily and departmental revenue trends.
     - Appointment outcome distributions (`COMPLETED`, `CANCELLED`, `NO_SHOW`, etc.).
     - 7-day × 24-hour peak-hour OPD heatmap identifying bottleneck hours.
     - Doctor clinical utilisation (% booked capacity vs working schedule).
     - Average patient wait time and doctor consultation duration from queue records.
     - Transparent, heuristic-based No-Show Risk scoring for upcoming bookings to enable proactive follow-ups.
     - RFC 4180 CSV export streaming for appointments and revenue records.
   - High-volume data sets (50,000+ appointments) must maintain indexed lookup performance with sub-second response times.

2. **AI Medical Triage Module**:
   - Patients requiring outpatient care need conversational symptom guidance recommending the appropriate medical specialty (e.g., Cardiology, Neurology, Orthopedics) and urgency level (`EMERGENCY`, `URGENT`, `ROUTINE`).
   - **Clinical Safety Critical Requirement**: Acute medical emergencies (e.g., crushing chest pain, acute stroke signs / FAST, severe shortness of breath, anaphylaxis, massive hemorrhage) must **immediately bypass any LLM provider** and trigger instantaneous red-flag emergency protocols, providing emergency hotline numbers (`108`, `112`, Hospital Emergency Desk).
   - **Data Privacy & Compliance (DPDP Act 2023)**: Raw patient symptom text must never be permanently stored or logged in plain text in persistent databases. Only anonymized operational audit metadata (urgency, suggested department, red-flag status) may be retained.
   - Flexible AI backend provider architecture allowing production LLM integration (Google Gemini 1.5 Flash via REST) with deterministic mock fallback for testing and offline environments.

## Decision

1. **Aggregation Pipelines with `$facet` & MongoDB Compound Indexing**:
   - Implemented `AnalyticsService` in `apps/api/src/modules/analytics/analytics.service.ts` using native MongoDB aggregation pipelines with `$facet` and date bucketing.
   - Compound indexes added to ensure index-covered scans:
     - `Appointment`: `{ status: 1, startAt: 1, doctorId: 1 }`, `{ patientId: 1, status: 1 }`, `{ startAt: 1, status: 1 }`.
     - `Invoice`: `{ status: 1, createdAt: -1 }`.
     - `QueueTicket`: `{ status: 1, createdAt: 1, doctorId: 1 }`, `{ status: 1, calledAt: 1, finishedAt: 1 }`.
   - Verified via `explain("executionStats")` in `apps/api/src/scripts/seedLargeAnalytics.ts` (`pnpm seed:large`).

2. **Transparent Heuristic No-Show Prediction**:
   - Explicitly designed and documented as a transparent heuristic scoring algorithm (not deceptive ML):
     - Past Patient No-Show Ratio: 40% weight (historical no-show count / past visits).
     - Booking Lead Time: 25% weight (longer advance bookings have higher risk).
     - Payment Status: 20% weight (unpaid bookings carry higher attrition).
     - Time-of-Day Risk: 15% weight (early morning / late evening slots).
   - Returns explainable risk factors (e.g., "Unpaid booking", "High booking lead time (14 days)", "Historical no-show rate: 50%").

3. **Rule-Based Emergency Safety Gate (Strict LLM Bypass)**:
   - Implemented `checkRedFlags(symptoms)` with 38 regex patterns covering Cardiac, Stroke/BEFAST, Respiratory, Hemorrhage, Unresponsive/Seizure, Anaphylaxis, and Trauma across English, Hindi transliteration, and Hinglish.
   - If a red flag is detected, the triage service returns immediately with `urgency: "EMERGENCY"`, `isRedFlag: true`, emergency hotlines (`108`, `112`), and first-aid instructions.
   - Vitest spies verify that the LLM provider `assessSymptoms` is **strictly called 0 times** on red-flag emergencies.

4. **Pluggable Triage Provider Interface**:
   - `TriageProvider` interface with `MockTriageProvider` (deterministic regex-based clinical routing) and `GeminiTriageProvider` (REST API client for Google Gemini 1.5 Flash using native `fetch` and strict JSON schema generation).
   - Zero symptom text persistence in database models.
   - Strict IP rate limiting via `triageRateLimiter` (10 requests per 15 minutes).

5. **Frontend Visualizations**:
   - Admin Analytics Tab built with Recharts (`AreaChart`, `PieChart`, `BarChart`, 7×13 heatmap matrix) in `apps/web/src/components/admin/AnalyticsDashboardTab.tsx`.
   - Patient AI Triage Page in `apps/web/src/pages/TriagePage.tsx` with symptom presets, high-contrast red emergency takeover card, and direct specialist booking integration routing to `/doctors?department=[slug]`.

## Consequences

- Full observability of hospital operations, clinical capacity, and financial flows.
- Patients receive immediate, reliable guidance with 100% deterministic safety guardrails for life-threatening emergencies.
- Compliance with Indian healthcare standards and DPDP Act 2023 privacy regulations.
