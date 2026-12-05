# Technical Architecture & API Reference

## 1. System Overview
SafeHer uses a decoupled client-server architecture built with Node.js/Express on the backend and React + Tailwind CSS + Leaflet on the frontend, served together as a single deployment unit in production.

```text
+-------------------------------------------------------------------+
|               Browser Clients (Desktop & Mobile Web)              |
|  - Woman User Dashboard (1-Click SOS, Live GPS, Contacts, Map)    |
|  - Volunteer Dashboard (SSE Alert Feed, Accept/Decline, Status)   |
|  - Admin Dashboard (KPIs, Map Monitor, Verification, Safe Zones)  |
+-----------------------------+-------------------------------------+
                              | HTTPS (REST JSON + SSE EventSource)
+-----------------------------v-------------------------------------+
|                    Express.js 5 API Server                        |
|  - Helmet Security Headers + CORS                                 |
|  - Auth & RBAC Middleware (HMAC-SHA256 JWT)                       |
|  - Crypto Module (scrypt Password Hash + AES-256-GCM Profile)     |
|  - SSE EventBus (/api/events/stream)                              |
+-----------------------------+-------------------------------------+
                              | node:sqlite (WAL) / PostgreSQL-ready
+-----------------------------v-------------------------------------+
|                     Relational Data Store                         |
|  users | emergency_contacts | volunteers | alerts |               |
|  alert_locations | alert_events | volunteer_declines |            |
|  safety_resources                                                 |
+-------------------------------------------------------------------+
```

## 2. Security & Privacy Architecture
- **Password Storage:** `crypto.scryptSync` with a unique 16-byte random salt per user and `crypto.timingSafeEqual` verification.
- **Authentication:** Signed HMAC-SHA256 JWT tokens (`Authorization: Bearer <token>`).
- **Field-Level Encryption:** Sensitive personal safety profile fields (`bloodType`, `allergies`, `emergencyNote`, `homeArea`) are encrypted at rest using **AES-256-GCM** with randomized 12-byte IVs and authentication tags.
- **Role-Based Access Control (RBAC):** Route-level middleware enforces `user`, `volunteer`, and `admin` privileges. Unverified volunteers are explicitly blocked (`403 Forbidden`) from accepting alerts.

## 3. Real-Time Alert Dispatch (SSE)
Connected clients subscribe to `GET /api/events/stream?token=<jwt>`.
- `sos_created`: Broadcasted immediately when a user triggers SOS to verified volunteers, admins, and the originating user.
- `alert_updated`: Broadcasted on live GPS pings (`location_ping`), volunteer acceptance (`accepted`), status transitions (`en_route`, `arrived`, `resolved`), or cancellation (`cancelled`).
- `volunteer_updated`: Broadcasted when availability changes or an admin verifies/suspends a volunteer.

## 4. REST API Endpoints
### Auth & Profile
- `POST /api/auth/register` — Register a new `user` or `volunteer`
- `POST /api/auth/login` — Authenticate with email & password
- `GET /api/auth/demo-accounts` — List seeded sandbox accounts
- `POST /api/auth/demo-login` — One-click demo sign-in
- `GET /api/auth/me` — Current authenticated user & profile
- `GET /api/profile`, `PUT /api/profile` — Read/update decrypted safety profile
- `GET /api/contacts`, `POST /api/contacts`, `PUT /api/contacts/:id`, `DELETE /api/contacts/:id` — Emergency contacts CRUD

### Emergency Alerts & Resources
- `POST /api/alerts/sos` — Trigger SOS alert with GPS coordinates
- `GET /api/alerts`, `GET /api/alerts/:id` — Alert history & live alert details
- `POST /api/alerts/:id/location` — Append live GPS coordinate breadcrumb
- `POST /api/alerts/:id/resolve`, `POST /api/alerts/:id/cancel` — Close active SOS
- `GET /api/resources/nearby?lat=&lng=` — Proximity-sorted safe zones and active verified responders

### Volunteer / Support Team
- `GET /api/volunteers/profile`, `PUT /api/volunteers/status` — Duty availability & patrol GPS
- `GET /api/volunteers/nearby-alerts` — Open nearby alerts & active/past missions
- `POST /api/volunteers/alerts/:id/accept`, `POST /api/volunteers/alerts/:id/decline`
- `PATCH /api/volunteers/alerts/:id/status` — Update mission (`en_route`, `arrived`, `resolved`)

### Admin & Analytics
- `GET /api/admin/kpis` — Core platform KPIs and category/status breakdowns
- `GET /api/admin/alerts` — Coordination-only alert feed
- `GET /api/admin/users` — Registered users directory
- `GET /api/admin/volunteers`, `PATCH /api/admin/volunteers/:id/verify` — Verification queue
- `GET/POST/PUT/DELETE /api/admin/resources` — Safety zones & support hubs CRUD
- `GET /api/admin/reports/export?format=csv|json` — Downloadable incident report

## 5. Deployment Guide
### Local Production Build
```bash
npm run install:all
npm run build
npm start
```
The Express server serves the compiled React SPA from `client/dist` alongside `/api/*` on port `4000` (configurable via `PORT`).

### Docker / Cloud (AWS ECS, Render, Railway, Fly.io)
Build and run using the included `Dockerfile`:
```bash
docker build -t safeher-platform .
docker run -p 4000:4000 -e JWT_SECRET=your-secret -e DATA_ENCRYPTION_KEY=your-key safeher-platform
```
For multi-instance production scaling, provision PostgreSQL using `docs/schema.sql` and store `DB_PATH` or `DATABASE_URL` in environment secrets.
