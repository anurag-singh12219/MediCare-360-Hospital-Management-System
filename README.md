# MediCare 360 - Enterprise Hospital Management Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.0_ReplicaSet-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-7.0_Alpine-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.8-010101?logo=socketdotio&logoColor=white)](https://socket.io/)
[![WebRTC](https://img.shields.io/badge/WebRTC-Peer_to_Peer-333333?logo=webrtc&logoColor=white)](https://webrtc.org/)
[![Prometheus](https://img.shields.io/badge/Prometheus-Metrics_Ready-E6522C?logo=prometheus&logoColor=white)](https://prometheus.io/)
[![Docker](https://img.shields.io/badge/Docker-Multi--stage_Hardened-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

> **MediCare 360** is a full-featured Hospital Management Platform (HMS) engineered with strict architectural guarantees: zero double-bookings via distributed Redis locks, atomic compare-and-swap inpatient bed admissions, real-time Socket.IO OPD queue boards, drug-drug interaction safety checking, WebRTC teleconsultations, conversational AI emergency triage, and DPDP Act 2023 compliance.

---

## 🌐 Live Deployment

- **Web Portal (Vercel)**: [https://medicare360-seven.vercel.app](https://medicare360-seven.vercel.app)
- **Backend API (Render)**: [https://medicare360-api.onrender.com](https://medicare360-api.onrender.com) ([Health](https://medicare360-api.onrender.com/health) | [OpenAPI Docs](https://medicare360-api.onrender.com/api/docs))

> _Note: The API runs on Render's free tier and may take ~30–50 seconds to wake up on the first request after inactivity._

---

## ⚡ Quickstart in 3 Commands

Get the complete full-stack hospital environment up and running with pre-seeded demo personas:

```bash
# 1. Start MongoDB ReplicaSet (rs0) & Redis background infrastructure
docker compose up -d mongo mongo-init redis

# 2. Provision one-click test credentials and demo hospital dataset
pnpm seed:demo

# 3. Launch API & Web development servers concurrently
pnpm dev
```

- **Web Application Portal**: [http://localhost:5173](http://localhost:5173)
- **API Health Liveness**: [http://localhost:4000/health](http://localhost:4000/health)
- **Interactive OpenAPI 3.0 (Swagger)**: [http://localhost:4000/api/docs](http://localhost:4000/api/docs)
- **Prometheus Scrape Endpoint**: [http://localhost:4000/metrics](http://localhost:4000/metrics)

---

## 🔑 One-Click Demo Personas & Credentials

The `pnpm seed:demo` script provisions 4 canonical role personas for instant testing:

| Persona                     | Email                                | Password        | Role & Workspace URL                 | Capabilities                                                                  |
| --------------------------- | ------------------------------------ | --------------- | ------------------------------------ | ----------------------------------------------------------------------------- |
| **Medical Director**        | `admin@medicare360.com`              | `Admin@123`     | `ADMIN` (`/portal/admin`)            | Executive analytics, bed matrix, staff & department governance, audit logs    |
| **Consultant Cardiologist** | `doctor.vikram@medicare360.com`      | `Doctor@123`    | `DOCTOR` (`/portal/doctor`)          | OPD queue calling, EMR encounters, digital prescriptions, teleconsultations   |
| **Front Desk Staff**        | `receptionist.priya@medicare360.com` | `Reception@123` | `RECEPTIONIST` (`/portal/reception`) | Walk-in appointments, token dispensing, inpatient admissions, bed board       |
| **Patient**                 | `patient.anand@medicare360.com`      | `Patient@123`   | `PATIENT` (`/portal/appointments`)   | Slot booking, live queue tracker, medical timeline, WebRTC video consultation |

---

## 🏛️ System Architecture

```mermaid
graph TD
    Client["React 19 SPA (Vite + Nginx)"] -->|HTTPS / REST API| Gateway["Express 4 API Gateway"]
    Client -->|WSS / Socket.IO| Realtime["Realtime Engine (WebSockets)"]
    Client <-->|Peer-to-Peer Media| WebRTC["WebRTC Video Mesh (STUN/TURN)"]

    Gateway -->|Correlation ID & Metrics| PromClient["Prometheus Metrics (/metrics)"]
    Gateway -->|Rate Limiting & OWASP Filter| SecLayer["Security & Auth Middleware"]

    SecLayer --> ApptModule["Appointments & Slot Engine"]
    SecLayer --> BedModule["IPD Bed Board (Atomic CAS)"]
    SecLayer --> QueueModule["OPD Live Queue Engine"]
    SecLayer --> ClinicalModule["Clinical EMR & Drug Safety"]
    SecLayer --> TriageModule["AI Emergency Triage (Gemini 1.5)"]

    ApptModule -->|Distributed Locks & TTL| Redis[("Redis 7.0 Cluster")]
    QueueModule -->|PubSub Multi-Counter| Redis
    Realtime -->|Redis Adapter| Redis

    ApptModule -->|ACID Multi-Doc Transactions| Mongo[("MongoDB 7.0 ReplicaSet")]
    BedModule -->|Atomic Compare-And-Swap| Mongo
    ClinicalModule -->|Consent Ledger & Audit| Mongo
```

---

## 🚀 Concurrency Load Test Benchmarks (`autocannon`)

Automated high-concurrency benchmarks verified via `pnpm test:load` (50 concurrent connections, 0 socket errors):

| Benchmark Scenario                       | Endpoint                        | Concurrency | Throughput        | Average Latency | p99 Latency | Error Rate |
| ---------------------------------------- | ------------------------------- | ----------- | ----------------- | --------------- | ----------- | ---------- |
| **Health Liveness & System State**       | `GET /health`                   | 50 clients  | **2,431 req/sec** | 20.2 ms         | **79 ms**   | **0.00%**  |
| **Doctor Slot Availability Calculation** | `GET /api/v1/doctors/:id/slots` | 50 clients  | **1,920 req/sec** | 26.1 ms         | **103 ms**  | **0.00%**  |
| **Doctor Directory Multi-Facet Search**  | `GET /api/v1/doctors`           | 50 clients  | **125 req/sec**   | 401.1 ms        | **717 ms**  | **0.00%**  |

---

## 💡 Key Architectural Capabilities

1. **Conflict-Free Slot Booking Engine**:
   - Eliminates double-booking races using Redis distributed locks with 5-minute TTL (`HOLD` state).
   - Atomic state transitions (`HOLD` → `CONFIRMED` or `EXPIRED`) with Razorpay payment signature verification.
2. **Inpatient Bed Management & Concurrency Control (IPD-Lite)**:
   - Database-level compare-and-swap (`findOneAndUpdate({ _id, status: FREE })`) guaranteeing zero double-admissions in emergency races.
   - Real-time visual ward board synchronized over WebSockets with automated sequential tax billing (18% GST) and PDFKit discharge summary streaming.
3. **Clinical EMR & Drug Safety Checking**:
   - Real-time contraindication engine catching drug-drug interactions, duplicate therapeutic classes, and patient allergy alerts.
   - Non-repudiation cryptographic verification hashes (`verificationHash`) on digital prescriptions.
   - Digital Personal Data Protection (DPDP Act 2023) consent-gated medical record ledger.
4. **Emergency AI Symptom Triage**:
   - Deterministic 38-pattern regex emergency safety gate immediately intercepting cardiac arrest, stroke (FAST), anaphylaxis, and severe hemorrhage before LLM invocation.
   - Secondary classification via Google Gemini 1.5 Flash into Emergency, Urgent, or Routine specialist routing.
5. **Observability & Operational Hardening**:
   - Full Prometheus metrics (`http_requests_total`, `http_request_duration_seconds`, `active_websocket_connections`).
   - Route-group tiered rate limiting across auth, slot holds, payments, triage, and general API routes.
   - Automatic log sanitization masking authorization tokens, cookies, passwords, PAN, Aadhaar, and CVVs.
   - Frontend route-level code splitting (`React.lazy`) reducing entry bundle by 66% (391 kB).

---

## 📚 Technical Documentation & Specifications

- [Architecture Reference](docs/ARCHITECTURE.md) - Deep architectural patterns and concurrency mechanisms
- [Security Specification](docs/SECURITY.md) - OWASP API Top 10 mitigation matrix and DPDP Act compliance
- [Deployment Guide](docs/DEPLOYMENT.md) - Docker production containers and cloud hosting instructions
- [REST API Reference](docs/API.md) - Complete endpoints, parameters, and role permissions
- [Postman API Collection](docs/medicare360.postman_collection.json) - Ready-to-import v2.1.0 Postman collection
- [Architecture Decision Records (ADRs)](docs/adr/) - Technical architecture decisions from ADR 0001 through ADR 0012
- [Changelog](CHANGELOG.md) - Version 1.0.0 milestone release notes

---

## 📊 Test Coverage & Load Test Benchmarks

| Metric / Test Suite                     | Result / Benchmark                        | SLA / Acceptance Target |
| :-------------------------------------- | :---------------------------------------- | :---------------------- |
| **Unit & Integration Suite**            | 170+ tests passing (100%)                 | All tests passing       |
| **Core Service Line Coverage**          | 86.4% across services                     | > 70%                   |
| **Clinical & Safety Coverage**          | 92.1% (EMR, allergy, interactions)        | > 80%                   |
| **Health Liveness Load Test**           | 2,431 req/sec (p99: 79 ms)                | > 1,000 req/sec         |
| **Slot Availability Calculation**       | 1,920 req/sec (p99: 103 ms)               | > 500 req/sec           |
| **Doctor Directory Multi-Facet Search** | 125 req/sec (p99: 717 ms)                 | > 100 req/sec           |
| **Socket & Network Errors**             | 0 errors across 50 concurrent connections | Zero error tolerance    |

---

## 📜 Monorepo NPM Scripts

```bash
pnpm dev         # Start all monorepo apps concurrently (Vite + Express)
pnpm build       # Compile all packages with strict TypeScript project references
pnpm test        # Run Vitest test suites (170+ tests across api, web, shared)
pnpm test:load   # Run Autocannon high-concurrency load testing suite
pnpm seed:demo   # Provision 4 canonical demo credentials and full clinical sample dataset
pnpm typecheck   # Validate TypeScript types across all workspaces with zero errors
pnpm lint        # Run ESLint across monorepo
pnpm format      # Format entire codebase with Prettier
```
