# Product Requirements Document (PRD)
## Women Safety & Emergency Assistance Platform (SafeHer)

### 1. Context & Vision
The **Women Safety & Emergency Assistance Platform (SafeHer)** is a safety-focused, responsive web application enabling women to instantly request emergency help from nearby verified volunteers, crisis support teams, and trusted contacts during unsafe or distress situations. The platform delivers sub-second emergency alert broadcasting, real-time GPS coordinate sharing, and coordinated incident resolution.

### 2. Problem Statement
Women traveling alone, commuting late at night, or residing independently face critical gaps in traditional safety tools:
- **Delayed access to emergency help** during high-stress moments
- **Lack of nearby responder coordination** and proximity dispatch
- **Dependence on manual phone calls** that are slow or impossible under threat
- **Fragmented emergency workflows** with no centralized coordination hub
- **Limited real-time location tracking** across responders and contacts

### 3. Objectives
#### Primary Objectives
- Provide immediate, one-click emergency assistance to women.
- Connect users in distress with nearby verified volunteers and support resources.
- Enable continuous real-time GPS location sharing during active incidents.
- Reduce average response times and improve safety outcomes.

#### Secondary Objectives
- Build a vetted, trusted network of community volunteers and NGO support units.
- Increase discoverability of nearby 24/7 safe zones, hospitals, and shelters.
- Support scalable multi-city deployment via standardized REST APIs and real-time event streaming.

### 4. Scope of Work
#### In-Scope (Phase 1)
- Desktop & mobile-responsive web application.
- One-click SOS emergency request & alert system (including silent mode).
- Real-time coordinate streaming and incident lifecycle tracking.
- Volunteer / support team verification, proximity dispatch, and status updates.
- Admin command dashboard for coordination, verification, safe zone management, KPIs, and reporting.

#### Out of Scope (Phase 1)
- Native iOS / Android mobile applications.
- Direct automated integration with municipal police CAD/911/112 dispatch systems.
- Wearable or IoT hardware triggers.

### 5. Functional Requirements
#### 5.1 User (Women) Features
- **Account Registration & Login:** Secure authentication with role assignment (`user`).
- **Personal Safety Profile:** Encrypted profile storing blood group, allergies, home commute area, and responder notes.
- **Trusted Emergency Contacts:** Add, view, and delete emergency contacts automatically flagged during SOS.
- **One-Click SOS Emergency Button:** Large, panic-friendly tap target with situation category selector, urgency level, and silent mode option.
- **Real-Time Location Sharing:** Browser Geolocation capture + continuous live location breadcrumb pings and interactive map updates.
- **Nearby Support Teams & Safe Zones:** Interactive map and distance-sorted directory of verified responders, safe havens, hospitals, and helpdesks.
- **Emergency Alert History:** Audit log of past alerts, assigned responders, and incident resolutions.

#### 5.2 Volunteer / Support Team Features
- **Registration & Verification:** Onboarding with organization, skills, and government/NGO ID reference; gated behind Admin approval.
- **Availability & Patrol Location:** Toggle `Available` / `Offline` and update patrol GPS coordinates.
- **Real-Time Nearby Alerts:** Receive instant SSE-pushed alerts within coverage radius with distance in kilometers.
- **Accept or Decline Requests:** Claim an open emergency alert or decline so it remains available to other nearby responders.
- **User Location & Incident Details:** View live moving user pin, breadcrumb path, and medical essentials (when permitted).
- **Update Response Status:** One-tap progression (`En Route` → `Arrived` → `Resolved`) with timeline audit notes.

#### 5.3 Admin Features
- **Operations & Coordination Monitor:** Real-time coordination map and live alert feed (coordination-only view respecting private medical boundaries).
- **Volunteer & Responder Verification:** Approve, reject, or suspend volunteer applicants.
- **Safety Zones & Resources Management:** Full CRUD and active/disabled toggles for safe zones, support hubs, hospitals, and shelters.
- **Users Directory:** Oversight of registered users, contact readiness, and alert counts.
- **KPIs & Incident Reports:** Live tracking of all 6 core KPIs and downloadable CSV / JSON incident reports.

### 6. Non-Functional Requirements
- **Performance:** Emergency alerts propagate to connected responders and admins in under 1 second via Server-Sent Events (SSE).
- **Security:** Scrypt password hashing with per-user salts, HMAC-SHA256 signed JWTs, AES-256-GCM field-level encryption for safety profiles, Helmet security headers, and strict Role-Based Access Control (RBAC).
- **Usability:** Panic-friendly high-contrast UI requiring a single tap to trigger SOS.
- **Scalability:** Stateless REST API + indexed relational schema ready for PostgreSQL migration and horizontal scaling.

### 7. High-Level User Flow
1. User registers and completes encrypted safety profile.
2. User adds trusted emergency contacts.
3. In an emergency, user taps the **SOS** button.
4. Alert is persisted and broadcasted with live GPS coordinates.
5. Nearby verified volunteers and support teams receive the real-time alert.
6. A responder accepts the request, shares ETA/distance, and updates status (`En Route` → `Arrived`).
7. Incident is resolved by the responder or confirmed safe by the user, closing the audit trail.

### 8. Key Performance Indicators (KPIs)
1. **Registered Users**
2. **Emergency Alerts Triggered**
3. **Average Response Time** (seconds from alert trigger to responder acceptance)
4. **Successful Assistance Rate** (% of non-cancelled closed alerts resolved safely)
5. **Volunteer Response Rate** (% of non-cancelled alerts claimed by a responder)
6. **Monthly Active Users (MAU)**

### 9. Assumptions & Constraints
- **Assumptions:** Volunteers undergo verification before active dispatch; users maintain accurate emergency details; internet connectivity is available during emergencies.
- **Constraints:** Web-only deployment in Phase 1; no direct police dispatch API integration.

### 10. Future Enhancements
- Native mobile apps with lock-screen SOS widget.
- Direct integration with police (112/911) and ambulance CAD APIs.
- Voice-activated / shake-triggered SOS alerts.
- Wearable & IoT panic button integration.
- AI-based route risk scoring and predictive hotspot alerting.
