# MediCare 360 - Production Deployment Guide

This guide details the deployment architecture, configuration parameters, and containerization setup for MediCare 360 across cloud platforms (Docker, Render, Railway, Vercel, AWS/DigitalOcean).

---

## 1. Environment Configuration Matrix

The following environment variables are required across environments:

### API Server (`apps/api`)

| Variable                  | Required    | Default / Example                                                                     | Purpose                                                        |
| ------------------------- | ----------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `NODE_ENV`                | Yes         | `production`                                                                          | Enables production optimizations, error masking, and metrics.  |
| `PORT`                    | Yes         | `4000`                                                                                | Port for the Express HTTP & Socket.IO server.                  |
| `LOG_LEVEL`               | No          | `info`                                                                                | Logging verbosity (`info`, `warn`, `error`).                   |
| `CORS_ORIGIN`             | Yes         | `https://medicare360.yourdomain.com`                                                  | Allowed web frontend origin(s) (comma-separated).              |
| `MONGODB_URI`             | Yes         | `mongodb+srv://user:pass@cluster.mongodb.net/medicare360?retryWrites=true&w=majority` | MongoDB connection URI (Atlas or ReplicaSet).                  |
| `REDIS_URL`               | Yes         | `rediss://default:token@cluster.upstash.io:6379`                                      | Redis connection URL for distributed locks & caching.          |
| `JWT_ACCESS_SECRET`       | Yes         | `(min 32 random characters)`                                                          | Secret key for signing 15-minute JWT access tokens.            |
| `JWT_REFRESH_SECRET`      | Yes         | `(min 32 random characters)`                                                          | Secret key for signing rotating refresh tokens.                |
| `RAZORPAY_KEY_ID`         | Conditional | `rzp_live_...` or `rzp_test_...`                                                      | Razorpay Merchant Key ID.                                      |
| `RAZORPAY_KEY_SECRET`     | Conditional | `...`                                                                                 | Razorpay Merchant Secret.                                      |
| `RAZORPAY_WEBHOOK_SECRET` | Conditional | `...`                                                                                 | HMAC secret for verifying Razorpay webhook events.             |
| `MOCK_PAYMENTS`           | No          | `false`                                                                               | When `true`, auto-approves test transactions for demo sandbox. |
| `GEMINI_API_KEY`          | Optional    | `AIzaSy...`                                                                           | Google Gemini API key for emergency medical triage.            |

### Web Client (`apps/web`)

| Variable               | Required | Default / Example                               | Purpose                                         |
| ---------------------- | -------- | ----------------------------------------------- | ----------------------------------------------- |
| `VITE_API_URL`         | Yes      | `https://api.medicare360.yourdomain.com/api/v1` | Base URL for REST API endpoints.                |
| `VITE_SOCKET_URL`      | Yes      | `https://api.medicare360.yourdomain.com`        | Base URL for Socket.IO real-time subscriptions. |
| `VITE_RAZORPAY_KEY_ID` | Optional | `rzp_test_...`                                  | Client-side Razorpay checkout key.              |

---

## 2. Docker Compose Production Deployment

The root `docker-compose.yml` provides a production-hardened topology comprising:

1. `medicare360-mongo` (MongoDB 7.0 ReplicaSet `rs0` for multi-document ACID transactions)
2. `medicare360-redis` (Redis 7 Alpine with persistent append-only files)
3. `medicare360-api` (Multi-stage Node.js 20 Alpine running as non-root `USER node`)
4. `medicare360-web` (Multi-stage Nginx Alpine SPA server with Gzip and static caching)

### Launching the Stack

```bash
# 1. Clone repository
git clone https://github.com/anurag-singh12219/MediCare-360-Hospital-Management-System.git
cd MediCare-360-Hospital-Management-System

# 2. Configure production secrets
cp .env.example .env
# Edit .env with your production credentials

# 3. Build and launch containers
docker compose up -d --build

# 4. Provision demo catalogue and initial accounts
docker compose exec api node dist/scripts/seedDemoMode.js
```

### Health & Monitoring Verification

```bash
# Check container status
docker compose ps

# API Liveness
curl http://localhost:4000/health

# Prometheus Metrics
curl http://localhost:4000/metrics

# Web Portal UI
curl -I http://localhost:5173
```

---

## 3. Cloud Provider Deployment Guides

### Option A: Render / Railway (PaaS Monorepo)

1. **MongoDB**: Create a free or dedicated cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
   - Add database user and configure Network Access to require static egress IP allowlisting (e.g. Railway/Render static outbound IPs) or private networking (VPC peering / AWS PrivateLink) for production environments. Unrestricted IPv4 access (`0.0.0.0/0`) is prohibited in production.
   - Copy connection string to `MONGODB_URI`.
2. **Redis**: Create a Redis instance on [Upstash](https://upstash.com/) or Railway Redis.
   - Copy Redis connection string to `REDIS_URL`.
3. **API Service (Web Service)**:
   - Root Directory: `.`
   - Build Command: `corepack enable && pnpm install && pnpm --filter @medicare360/shared build && pnpm --filter @medicare360/api build`
   - Start Command: `node apps/api/dist/server.js`
   - Add Environment Variables from Table 1.
4. **Web Frontend (Static Site or Docker)**:
   - Root Directory: `.`
   - Build Command: `corepack enable && pnpm install && pnpm --filter @medicare360/shared build && pnpm --filter @medicare360/web build`
   - Publish Directory: `apps/web/dist`
   - Rewrite rule: `/* -> /index.html` (SPA routing).

### Option B: Vercel (Frontend) + Render (Backend)

1. **Backend API on Render** (using the included `render.yaml` Blueprint or manual Web Service):
   - Connect your GitHub repository in [Render](https://render.com).
   - Set **Root Directory** to `.`, **Build Command** to `corepack enable && pnpm install && pnpm --filter @medicare360/shared build && pnpm --filter @medicare360/api build`, and **Start Command** to `node apps/api/dist/server.js`.
   - Set **Health Check Path** to `/health`.
   - Configure `MONGODB_URI` (MongoDB Atlas), `REDIS_URL` (Upstash Redis), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN` (your Vercel URL, e.g. `https://medicare360.vercel.app`).
2. **Web Frontend on Vercel** (using the included `vercel.json`):
   - Import the repository in [Vercel](https://vercel.com) (Root Directory `.` or `apps/web` — both have `vercel.json` configured with SPA rewrites).
   - Add Environment Variables:
     - `VITE_API_URL`: `https://<your-render-service>.onrender.com/api/v1`
     - `VITE_SOCKET_URL`: `https://<your-render-service>.onrender.com`
   - Deploy and update `CORS_ORIGIN` on Render with your live Vercel domain.

---

## 4. Database Migrations & Seeding in Production

To seed demo accounts and catalog in a remote environment:

```bash
# Run one-click seed script against live database
MONGODB_URI="<your-atlas-uri>" pnpm --filter @medicare360/api seed:demo
```
