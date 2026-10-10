# MediCare 360

[![CI](https://github.com/medicare360/medicare360/actions/workflows/ci.yml/badge.svg)](https://github.com/medicare360/medicare360/actions)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

> **MediCare 360** is a production-grade Hospital Management System (HMS) built on the MERN stack with TypeScript, Redis, BullMQ, and Socket.IO. It eliminates double-bookings with database-enforced concurrency locks, provides a live real-time OPD queue with dynamic wait time estimation, and enforces consent-driven medical records access with comprehensive audit logging.

---

## 🏗️ Monorepo Architecture

Managed with **pnpm workspaces**:

```
medicare360/
├── apps/
│   ├── api/             # Express 4 + TypeScript + Mongoose + BullMQ + Socket.IO
│   └── web/             # React 19 + Vite + Tailwind CSS 4 + shadcn/ui
├── packages/
│   └── shared/          # Shared Zod schemas, TypeScript types, enums, timezone utilities
├── docs/                # Architecture docs, Master Spec, ADRs, Learning Log
└── docker-compose.yml   # Multi-container setup (API, Web, Mongo Replica Set, Redis)
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js**: v20+ (tested on v24)
- **pnpm**: v9+ (tested on v12)
- **Docker & Docker Desktop** (for MongoDB replica set & Redis)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Environment Setup

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

### 3. Start Local Infrastructure

Run MongoDB (with single-node replica set `rs0` for transaction support) and Redis:

```bash
docker compose -f docker-compose.dev.yml up -d
```

### 4. Run Development Servers

```bash
pnpm dev
```

- API runs at: `http://localhost:4000` (`/health` liveness probe)
- Web client runs at: `http://localhost:5173`

---

## 🧪 Available Scripts

| Command          | Description                                            |
| :--------------- | :----------------------------------------------------- |
| `pnpm dev`       | Start all apps concurrently in development mode        |
| `pnpm build`     | Compile all workspaces with strict project references  |
| `pnpm test`      | Run Vitest test suites across all packages             |
| `pnpm typecheck` | Run TypeScript strict type verification                |
| `pnpm lint`      | Run ESLint with flat configuration across the monorepo |
| `pnpm format`    | Format entire codebase with Prettier                   |

---

## 🐳 Running Full Stack in Docker

To spin up all services including compiled production API and Web containers:

```bash
docker compose up --build
```

- Web: `http://localhost:5173`
- API Health: `http://localhost:4000/health`
