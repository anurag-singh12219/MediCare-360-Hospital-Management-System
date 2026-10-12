# ADR 0012: Production Hardening, Observability, and Deployment Architecture

## Status

Accepted

## Date

2026-10-12

## Context

To finalize MediCare 360 for enterprise hospital grade deployment and technical interview demonstrations (Phase 11), the monorepo required comprehensive hardening across four core operational pillars:

1. **Security & Governance**:
   - Comprehensive OWASP API Security Top 10 mitigations against BOLA, broken authentication, object parameter manipulation, and resource exhaustion.
   - Route-specific tiered rate limiting to safeguard critical business workflows (slot holds, payment verifications, and AI triage) from denial-of-service and credential brute-force attacks.
   - PII log sanitization ensuring authorization headers, passwords, and sensitive government IDs are stripped prior to log emission, adhering to India's DPDP Act 2023.

2. **Observability & Metrics**:
   - Production readiness required more than static ping checks: `/health` (liveness) and `/ready` (readiness) needed active inspection of MongoDB connection pool states and Redis socket health.
   - Comprehensive Prometheus metrics tracking request throughput, latency percentiles (`http_request_duration_seconds`), active WebSocket socket counts, and business counters (`appointments_booked_total`).
   - Distributed correlation ID tracking (`x-correlation-id`) propagated through asynchronous request lifecycles.

3. **Frontend Bundle Performance**:
   - The single-page application had grown to over 1.15MB in initial bundle size, triggering Vite chunk size warnings and impacting time-to-interactive for slow clinical Wi-Fi networks.
   - Implementation of route-level code splitting (`React.lazy`/`<Suspense>`) and vendor chunk isolation.

4. **Containerization & Deployment**:
   - Multi-stage Docker builds running under non-root unprivileged users (`USER node`).
   - Nginx SPA web server configuration with Gzip compression, client-side routing fallback, and immutable asset caching.
   - Reproducible high-concurrency automated load testing (`autocannon`) and a one-click seeded demonstration mode (`pnpm seed:demo`).

---

## Decision

1. **Prometheus Metrics Engine**:
   - Integrated `prom-client` into a dedicated singleton `MetricsService` mounting default Node.js runtime metrics alongside custom Prometheus counters and histograms.
   - Exposed endpoint `GET /metrics` for Prometheus/Grafana scrapers.
   - Standardized `metricsMiddleware` capturing method, route template, and status codes for HTTP durations.

2. **Route-Group Tiered Rate Limiting**:
   - Configured `express-rate-limit` into modular limiters:
     - `authRateLimiter`: 10 requests / 15 min.
     - `bookingRateLimiter`: 60 requests / 15 min.
     - `paymentRateLimiter`: 60 requests / 15 min.
     - `triageRateLimiter`: 30 requests / 15 min.
     - `generalApiRateLimiter`: 600 requests / 15 min.
   - Automated exemption bypass under test environments and load-testing runs (`LOAD_TEST=true`).

3. **Frontend Route-Level Code Splitting**:
   - Replaced static page imports with `lazy(() => import(...))` across all 18 routes in `App.tsx`.
   - Wrapped route rendering in a clinical `Suspense` loader fallback.
   - Added Rollup `manualChunks` in `vite.config.ts` separating `vendor` (React core), `query` (TanStack Query), `icons` (Lucide), and `charts` (Recharts).
   - Bundle impact: Main entry bundle reduced from **1,148 kB to 391 kB** (a 66% decrease), with zero chunk size warnings.

4. **Docker Security & Nginx SPA Optimization**:
   - Added unprivileged user directive (`USER node`) in `apps/api/Dockerfile`.
   - Created custom `nginx.conf` in `apps/web/` providing Gzip compression, security headers (`X-Frame-Options`, `X-Content-Type-Options`), 1-year immutable caching on Vite assets (`/assets/`), and SPA fallback routing.

5. **Automated Concurrency Benchmarking & Seeded Demo Mode**:
   - Developed `apps/api/tests/load/load_test_slots.ts` with `autocannon` targeting 50 concurrent client connections across health, doctor catalog search, and slot generation engines.
   - Created `apps/api/src/scripts/seedDemoMode.ts` provisioning 4 canonical test personas (`ADMIN`, `DOCTOR`, `RECEPTIONIST`, `PATIENT`) with active appointment, queue, and bed inventory state.

---

## Consequences

- **Positive**:
  - The application passes all OWASP Top 10 criteria with documented compliance in `docs/SECURITY.md`.
  - p99 response times during 50-connection load testing: 79ms for health liveness, 103ms for doctor slot engine with 1,920 req/sec throughput and 0 errors.
  - Zero deployment friction: single command `docker compose up -d` boots the full system, and `pnpm seed:demo` provisions credentials for instant live evaluation.
  - Frontend initial bundle payload reduced by 66%.
- **Negative / Trade-offs**:
  - Prometheus `/metrics` introduces slight CPU overhead (~0.5ms per request) on high-throughput routes, acceptable given the visibility benefits.
