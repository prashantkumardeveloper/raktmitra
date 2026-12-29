<div align="center">
  <img src="./assets/banner.png" alt="RaktMitra Banner" width="100%" />

  <br />
  <br />

  <img src="./assets/logo.svg" alt="RaktMitra Logo" width="72" height="72" />

  <h1>RaktMitra</h1>
  <p><strong>Every Drop Counts. Every Connection Saves Lives.</strong></p>

  <p>
    <a href="https://raktmitra-one.vercel.app" target="_blank" rel="noopener noreferrer">
      <img src="https://img.shields.io/badge/Live_Demo-Visit_RaktMitra-B91C1C?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo - Visit RaktMitra" />
    </a>
  </p>

  <p>
    An emergency blood donor coordination platform connecting patients and hospitals with eligible nearby blood donors using PostGIS geospatial matching, BullMQ multi-wave escalation, and real-time Socket.IO updates.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-15%20App%20Router-000000?style=for-the-badge&logo=nextdotjs" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Node.js-Express_API-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/PostgreSQL-PostGIS-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL PostGIS" />
    <img src="https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge&logo=prisma" alt="Prisma" />
    <img src="https://img.shields.io/badge/Redis-BullMQ-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis BullMQ" />
    <img src="https://img.shields.io/badge/Socket.IO-Real--Time-010101?style=for-the-badge&logo=socketdotio" alt="Socket.IO" />
  </p>
</div>

---

## 🚀 Live Demo

Experience **RaktMitra** live:

- **Production Application**: [Visit RaktMitra – Live Application](https://raktmitra-one.vercel.app)
- **Backend API Health**: [https://raktmitra-api.vercel.app/health](https://raktmitra-api.vercel.app/health)
- **Hosting Architecture**:
  - **Frontend (`apps/web`)**: Next.js 15 App Router deployed on Vercel (`raktmitra`)
  - **Backend (`apps/api`)**: Express REST API + Socket.IO WebSockets deployed on Vercel Functions with Fluid Compute (`raktmitra-api`)
  - **Database**: Managed Neon PostgreSQL 16 + PostGIS (`raktmitra-db`)
  - **Queue / Wave Escalation**: BullMQ + Redis architecture (`REDIS_URL`) paired with PostgreSQL-backed idempotent wave sweep (`GET /api/internal/process-waves`)

---

## Table of Contents
- [Live Demo](#-live-demo)
- [Project Overview](#project-overview)
- [Real-World Problem Statement](#real-world-problem-statement)
- [Proposed Solution](#proposed-solution)
- [Key Features](#key-features)
- [System Architecture](#system-architecture)
- [Database Architecture](#database-architecture)
- [Blood Request & Multi-Wave Escalation Workflow](#blood-request--multi-wave-escalation-workflow)
- [Folder Structure](#folder-structure)
- [Screenshots](#screenshots)
- [Installation & Local Setup](#installation--local-setup)
- [Environment Configuration](#environment-configuration)
- [Database Migrations & Seeding](#database-migrations--seeding)
- [Testing & Synthetic Simulator](#testing--synthetic-simulator)
- [API Documentation](#api-documentation)
- [Deployment Readiness](#deployment-readiness)
- [Security & Privacy Considerations](#security--privacy-considerations)
- [Future Enhancements](#future-enhancements)
- [Medical & Emergency Disclaimer](#medical--emergency-disclaimer)
- [Developer Details](#developer-details)

---

## Project Overview

**RaktMitra** is a production-structured, full-stack emergency blood donor coordination platform. Instead of relying on broadcast social media posts or exposing personal phone numbers publicly, RaktMitra uses **PostgreSQL + PostGIS** spatial radius queries, a **versioned medical eligibility rules engine**, **BullMQ + Redis** notification waves, and **Socket.IO** real-time coordination to match patients and verified hospitals with compatible, eligible donors nearby.

---

## Real-World Problem Statement

During urgent blood shortages, families and hospital coordinators frequently face:
1. **Unstructured Outreach**: Broadcast messages circulate for days even after the blood requirement is fulfilled.
2. **Donor Privacy Exposure**: Attendants and donors often share personal mobile numbers publicly, leading to spam and harassment.
3. **Donor Fatigue**: Alerting everyone city-wide rather than starting with the nearest compatible donors lowers response rates.
4. **Medical Eligibility Mistakes**: Contacting donors who donated too recently or have active deferrals wastes critical minutes.

---

## Proposed Solution

RaktMitra introduces a structured, privacy-preserving coordination pipeline:
- **Coarse Public Discovery**: Public search and OpenStreetMap views reveal only ~1 km neighborhood circles and masked initials.
- **Protected Contact Handshake**: Donor mobile numbers remain masked until an eligible donor explicitly accepts or marks **On The Way**.
- **Automated Multi-Wave Dispatch**: Requests launch Wave 1 (`5 km`), automatically expand via BullMQ to Wave 2 (`15 km`) and Final Escalation (`30 km`), and expire cleanly if unfulfilled.
- **Medically Approved Configurable Rules**: Eligibility rules (age bounds, donation interval, temporary deferrals) are stored as versioned, admin-managed records requiring a named medical advisor approval—never hard-coded assumptions.

---

## Key Features

- **RBC Blood Group Compatibility Engine**: Full 8-group (`A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`) RBC compatibility matrix with strictly separated Plasma (`FFP`) and Platelet compatibility boundaries.
- **Configurable Eligibility Rules Engine**: Tracks `ruleVersion` on every evaluation, marks uncertain donors as `PENDING_VERIFICATION`, and calculates `nextEligibleDate` for interval/deferral holds.
- **PostGIS Geospatial Matching**: `geography(Point, 4326)` columns with GIST spatial indexes (`ST_DWithin` & `ST_Distance`).
- **BullMQ Multi-Wave Scheduler**: Exponential backoff retries, cancellation on fulfillment, and idempotency keys preventing duplicate notifications across waves.
- **Real-Time Socket.IO Sync**: Live updates for `request:created`, `donor:notified`, `donor:accepted`, `donor:declined`, `donor:on_the_way`, `donor:cancelled`, `request:escalated`, `request:completed`, and `request:expired`.
- **Extensible Notification Providers**: In-App, Email (Nodemailer SMTP), SMS (Twilio or Webhook), and Web Push (VAPID) — explicitly recording `SKIPPED_UNCONFIGURED` when credentials are not configured.
- **Role-Based Dashboards**: Dedicated Donor, Requester, Hospital, and Admin consoles plus Abuse Reporting, Blocklists, Consent Management, Account Deletion, and Audit Logs.

---

## System Architecture

```mermaid
flowchart LR
  Web["Next.js 15 App Router<br/>Tailwind + Leaflet OSM + Socket.IO"] -->|REST + JWT| API["Node.js + Express API<br/>Controller / Service / Security Layer"]
  Web <-->|WebSocket Events| Socket["Socket.IO Server"]
  API --> Repo["Prisma ORM + PostGIS<br/>GIST Spatial Queries"]
  Repo --> PG[("PostgreSQL 16 + PostGIS")]
  API --> Queue["BullMQ Wave Orchestrator"]
  Queue <--> Redis[("Redis 7")]
  Queue --> Notify["Notification Service<br/>In-App / SMTP / SMS / VAPID Push"]
  Notify --> Socket
```

---

## Database Architecture

The normalized PostgreSQL schema (`apps/api/prisma/schema.prisma`) includes 13 tables with foreign keys, unique constraints, composite indexes, status enums, and PostGIS `geography(Point, 4326)` GIST indexes:

- `users` — Core accounts, bcrypt password hashes, RBAC roles (`DONOR`, `REQUESTER`, `HOSPITAL`, `ADMIN`), blocklist & soft-deletion flags.
- `donor_profiles` — Blood group, DOB, coarse/exact coordinates, `location_geog`, availability, deferral & versioned eligibility status.
- `patient_profiles` — Requester/attendant metadata.
- `hospitals` — Clinical registration, blood bank license, `location_geog`, and admin verification workflow (`PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`).
- `blood_requests` — Patient request, component (`RBC`, `PLASMA`, `PLATELETS`), urgency, duplicate fingerprint, wave state, and expiry.
- `donor_matches` — Unique `(request_id, donor_profile_id)` tracking wave number, distance, ranking score, response status, and contact reveal flag.
- `donations` — Verified donation history linked to the eligibility rule version applied.
- `eligibility_rules` — Versioned, medical-advisor-approved eligibility rules editable by Admins.
- `notifications` — Multi-channel delivery log with unique `idempotency_key`.
- `reports` — Abuse/fake-request/privacy reports moderated by Admins.
- `audit_logs` — Immutable security and moderation trail.
- `user_consents` — Granular consent & data retention preferences.
- `support_tickets` — Contact & feedback submissions.

---

## Blood Request & Multi-Wave Escalation Workflow

```mermaid
sequenceDiagram
  autonumber
  participant R as Requester / Hospital
  participant API as RaktMitra API
  participant DB as PostgreSQL + PostGIS
  participant Q as BullMQ + Redis
  participant D as Compatible Donors
  participant WS as Socket.IO

  R->>API: POST /api/requests (checked for rate limit & duplicates)
  API->>DB: Save BloodRequest + ST_DWithin(5 km) query
  API->>Q: Enqueue Wave 2 (5m), Escalate (15m), Expire (2h)
  API->>D: Wave 1 Notifications (phones masked)
  alt Donor Accepts in Wave 1
    D->>API: POST /api/donors/matches/:id/respond (ACCEPT)
    API->>DB: Unlock contactRevealed = true
    API-->>WS: Emit donor:accepted to Requester
  else No Commitment After Wave 1 Wait
    Q->>API: Trigger WAVE_2 (15 km)
    API->>DB: Query eligible donors excluding Wave 1
    API-->>WS: Emit request:escalated
  else Still Unfulfilled After Wave 2 Wait
    Q->>API: Trigger ESCALATE (30 km)
    API-->>WS: Emit request:escalated (final)
  end
```

---

## Folder Structure

```text
RaktMitra/
├── apps/
│   ├── api/                        # Node.js + Express + Prisma + PostGIS + BullMQ + Socket.IO
│   │   ├── prisma/
│   │   │   ├── migrations/         # SQL migrations with PostGIS extension & GIST indexes
│   │   │   ├── schema.prisma       # Normalized database schema
│   │   │   └── seed.ts             # Demo seed records (no personal developer info)
│   │   ├── src/
│   │   │   ├── config/             # Zod env validation & redacted structured logger
│   │   │   ├── db/                 # Repository interface, PrismaPostGISRepository, MemoryRepository
│   │   │   ├── middleware/         # JWT auth, RBAC, Helmet, CORS, rate-limit, sanitization
│   │   │   ├── modules/            # auth, donors, requests, hospitals, admin, notifications, public
│   │   │   ├── queue/              # BullMQ WaveOrchestrator & exponential retry worker
│   │   │   └── socket/             # Socket.IO real-time event server
│   │   └── tests/                  # Integration tests, fake-timer wave tests, 3k-donor simulator
│   └── web/                        # Next.js 15 App Router frontend (Vercel-ready)
│       └── src/
│           ├── app/                # Public pages & Donor/Requester/Hospital/Admin dashboards
│           ├── components/         # RaktMitraLogo SVG, Navbar, Footer, DonorMap (OSM), Providers
│           └── lib/                # Env-configured API client & Socket.IO client
├── packages/
│   └── shared/                     # Shared Zod schemas, RBC/Plasma compatibility, Eligibility Engine,
│                                   # RuleBasedDonorRanker + ML baseline gate, Developer branding
├── assets/                         # Custom logo SVG, banner PNG, and genuine UI screenshots
├── docs/                           # Architecture & API documentation
├── docker-compose.yml              # PostgreSQL+PostGIS, Redis, API, and Web services
├── .env.example                    # Complete environment template
└── package.json                    # npm workspaces root
```

---

## Screenshots

### Home Page & Live Coordination Overview
![RaktMitra Home Page](./assets/screenshot-home.png)

### Find Blood — Coarse Privacy Search & OpenStreetMap View
![RaktMitra Find Blood](./assets/screenshot-find-blood.png)

### Emergency Blood Request Dispatch
![RaktMitra Emergency Request](./assets/screenshot-emergency-request.png)

### Role-Based Access & Demo Portal
![RaktMitra Login Portal](./assets/screenshot-login.png)

---

## Installation & Local Setup

### Prerequisites
- **Node.js** `>= 20` and **npm** `>= 10`
- **PostgreSQL 16** with **PostGIS** extension (or Docker)
- **Redis 7** (or Docker)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/<your-username>/raktmitra.git
cd raktmitra
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
```
Update `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, and `CORS_ORIGINS` in `.env`.

### 3. Option A — Start PostgreSQL + PostGIS & Redis via Docker
```bash
docker compose up -d postgres redis
```

### 4. Generate Prisma Client, Migrate & Seed
```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

### 5. Start Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`

*(For quick local evaluation without Docker, the API also supports `STORAGE_DRIVER=memory` with seeded demo accounts.)*

---

## Environment Configuration

See [`.env.example`](./.env.example) for all variables:
- **Core**: `PORT`, `NODE_ENV`, `STORAGE_DRIVER` (`prisma` | `memory`), `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `CORS_ORIGINS`
- **Frontend (Vercel-ready)**: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`
- **Waves**: `WAVE1_WAIT_MS`, `WAVE2_WAIT_MS`, `REQUEST_EXPIRY_MS`, `WAVE1_RADIUS_KM`, `WAVE2_RADIUS_KM`, `ESCALATION_RADIUS_KM`
- **Email (Optional)**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- **SMS (Optional)**: `SMS_PROVIDER` (`none` | `twilio` | `webhook`), `SMS_ACCOUNT_SID`, `SMS_AUTH_TOKEN`, `SMS_FROM_NUMBER`, `SMS_WEBHOOK_URL`
- **Web Push (Optional)**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`

---

## Database Migrations & Seeding

```bash
# Generate Prisma Client
npm run prisma:generate

# Apply PostgreSQL + PostGIS SQL migrations
npm run prisma:migrate

# Seed demo hospital, admin, requester, donors, and eligibility rule v1
npm run prisma:seed
```

---

## Testing & Synthetic Simulator

Run the full verification suite (uses Vitest fake timers for wave escalation and a 3,000-donor / 250-request synthetic simulator—zero real patient data):

```bash
# TypeScript checks across all workspaces
npm run typecheck

# Unit tests, API integration tests, privacy checks, fake-timer escalation & 3,000-donor simulator
npm test

# ESLint checks
npm run lint

# Full production build (shared + api + Next.js web)
npm run build
```

---

## API Documentation

Full endpoint and WebSocket specifications are documented in [`docs/API.md`](./docs/API.md) and [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

---

## Deployment Readiness

RaktMitra is structured for zero-code-change deployment:
- **Frontend (`apps/web`)**: Deploy directly to **Vercel** (root directory `apps/web` or monorepo build) by setting `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL`.
- **Backend (`apps/api`)**: Deploy via Docker (`apps/api/Dockerfile`) or any Node.js host (Render, Railway, Fly.io, AWS ECS) with managed PostgreSQL + PostGIS and Redis. Set `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `CORS_ORIGINS`, and optional SMTP/SMS/VAPID credentials.

---

## Security & Privacy Considerations

- **Password & Token Security**: `bcryptjs` hashing + signed JWTs + RBAC middleware on all protected routes.
- **Abuse Prevention**: Rate limiters (`express-rate-limit`), SHA-256 request duplicate fingerprinting, hospital verification, user reporting, blocklists, and audit logs.
- **Contact & Location Privacy**: Public endpoints never return phone numbers, emails, or exact coordinates. Phone numbers unlock only after explicit donor acceptance.
- **Consent & Retention**: Users can manage outreach consent, retention days, and delete/anonymize their account (`DELETE /api/auth/me`).

---

## Future Enhancements

- **ML Donor Response Prediction**: `packages/shared/src/ranking.ts` already defines `DonorResponsePredictor`, `LogisticRegressionPredictor`, and `evaluatePredictorAgainstBaseline()` so any trained response-probability model can be benchmarked against the transparent `RuleBasedDonorRanker` before adoption.
- **Automated Blood Bank Inventory Sync**: HL7/FHIR-compatible blood component availability feeds for verified partner hospitals.
- **Multilingual Emergency Alerts**: Localized SMS/Push templates for regional accessibility.

---

## Medical & Emergency Disclaimer

> **Important:** RaktMitra is a voluntary blood donor coordination platform. It does **not** replace emergency medical services (108/112) or licensed blood-bank cross-matching, serology screening, and clinical transfusion protocols. All eligibility rule parameters in this repository are configurable defaults and must be reviewed and approved by qualified blood-bank medical professionals prior to clinical use.

---

## Developer Details

Developed with dedication by **Prashant Kumar**.

For project queries, feedback, and technical support:
- **Developer Name**: Prashant Kumar
- **Email**: [developer.prashant.kumar@gmail.com](mailto:developer.prashant.kumar@gmail.com)
- **Phone**: [+91 8102985206](tel:+918102985206)
