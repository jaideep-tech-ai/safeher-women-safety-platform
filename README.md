# SafeHer — Women Safety & Emergency Assistance Platform

A full-stack, real-time web platform designed to help women request immediate emergency assistance, stream live GPS locations, coordinate with verified volunteers & support teams, locate 24/7 safe zones, and monitor platform KPIs from an Admin Command Dashboard.

## Deliverables Included
- **Functional Web Application (`client/` & `server/`):**
  - **Woman User Dashboard:** Panic-friendly 1-click SOS button (with silent mode & category quick-select), live GPS tracking & breadcrumb map, encrypted safety profile (AES-256-GCM), emergency contacts CRUD, nearby safe zones & responders, and alert history.
  - **Volunteer / Support Team Dashboard:** Real-time nearby SOS alerts via Server-Sent Events (SSE), Accept/Decline request handling, mission status progression (`En Route` → `Arrived` → `Resolved`), patrol coordinate & availability toggles.
  - **Admin Command Dashboard:** 6 live KPIs, category & status analytics, coordination-only live map monitor, volunteer verification queue, safety zones CRUD, users directory, and CSV/JSON incident report export.
- **PRD & Technical Documentation (`docs/`):**
  - [Product Requirements Document](docs/PRD.md)
  - [Technical Architecture & API Reference](docs/ARCHITECTURE.md)
  - [Portable SQL Schema](docs/schema.sql)
- **Deployment-Ready Build:**
  - Single-command frontend production bundle (`client/dist`) served by Express (`npm run build && npm start`), plus `Dockerfile` and `.env.example`.

## Quick Start

```bash
# 1. Install backend and frontend dependencies
npm run install:all

# 2. Run API + Vite frontend in development mode
npm run dev
```

- Frontend Dev Server: `http://localhost:5173`
- Backend API Server: `http://localhost:4000`

### Production Build & Run

```bash
npm run build
npm start
```

Open `http://localhost:4000` to use the full production-bundled application.

## Automated Tests

```bash
npm test
```

## Demo Accounts (1-Click Login Available on Sign-In Screen)
All seeded accounts share password `Safety@2026` (or use the **Instant Role Sandbox** buttons on the login page):
- **Woman User:** `priya@safeher.org` / `aisha@safeher.org`
- **Verified Volunteer:** `volunteer@safeher.org`
- **Verified Support Team:** `support@safeher.org`
- **Pending Volunteer:** `pending.volunteer@safeher.org`
- **Platform Admin:** `admin@safeher.org`
