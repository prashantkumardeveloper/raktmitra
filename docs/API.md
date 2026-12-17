# RaktMitra REST API & WebSocket Documentation

Base URL: `${NEXT_PUBLIC_API_URL}` (e.g., `http://localhost:4000/api`)

## Authentication & Privacy
- Authentication uses **JWT Bearer tokens** (`Authorization: Bearer <token>`).
- Passwords are hashed with `bcryptjs` (`BCRYPT_ROUNDS`).
- Donor phone numbers and exact street coordinates are **never** exposed in public search endpoints or unaccepted match payloads.

## Endpoints

### Health & Public Stats
- `GET /health` — Service health and notification provider capability flags.
- `GET /api/public/stats` — Real database-derived impact metrics and active notification providers.
- `POST /api/public/support` — Submit contact/feedback ticket (`name`, `email`, `subject`, `message`).

### Authentication (`/api/auth`)
- `POST /api/auth/register/donor` — Register voluntary donor, evaluate initial eligibility under active medical rule, record consent.
- `POST /api/auth/register/requester` — Register patient/attendant requester.
- `POST /api/auth/register/hospital` — Register hospital/blood bank (initial status `PENDING`).
- `POST /api/auth/login` — Authenticate and receive JWT + role.
- `GET /api/auth/me` — Fetch authenticated profile, role sub-profile, and consents.
- `GET /api/auth/consents` / `PUT /api/auth/consents` — View or update data retention and outreach consent.
- `DELETE /api/auth/me` — Soft-delete and anonymize personal contact details.

### Donors (`/api/donors`)
- `GET /api/donors/search` — **Public** compatibility & coarse-location search (`bloodGroup`, `city`, `availableOnly`, `latitude`, `longitude`, `radiusKm`). Returns masked names & ~1 km coarse coordinates only.
- `GET /api/donors/me` — *(DONOR)* Dashboard data: profile, eligibility breakdown + `ruleVersion`, assigned requests, donation history, notifications.
- `PATCH /api/donors/me` — *(DONOR)* Toggle availability, update last donation date or temporary deferral; automatically re-evaluates eligibility.
- `POST /api/donors/matches/:matchId/respond` — *(DONOR)* Respond with `ACCEPT`, `DECLINE`, `ON_THE_WAY`, or `CANCEL_ACCEPTANCE`.

### Blood Requests (`/api/requests`)
- `GET /api/requests/public/active` — Sanitized live active emergencies feed (no patient names or phone numbers).
- `POST /api/requests` — *(AUTH)* Submit emergency request, checks duplicate fingerprint (`409` on duplicate), launches Wave 1 PostGIS matching & BullMQ escalation timers.
- `GET /api/requests/my` — *(AUTH)* Requester/hospital requests with matched donors (donor phones masked until `ACCEPTED`/`ON_THE_WAY`).
- `GET /api/requests/:id` — *(AUTH)* Detailed request view for owner, assigned hospital, or admin.
- `POST /api/requests/:id/cancel` — Cancel active request and clear scheduled BullMQ wave timers.
- `POST /api/requests/:id/complete` — Mark request completed, record `Donation` rows, and update donor interval eligibility.

### Hospitals & Admin (`/api/hospitals`, `/api/admin`)
- `GET /api/hospitals/verified` — Public list of verified clinical partners.
- `GET /api/hospitals/me` — *(HOSPITAL)* Hospital verification status, requests, and donor responses.
- `GET /api/admin/overview` — *(ADMIN)* Platform KPIs, hospitals, donors, requests, reports, eligibility rules, and audit logs.
- `PATCH /api/admin/hospitals/:id/verify` — *(ADMIN)* Set hospital `VERIFIED`, `REJECTED`, or `SUSPENDED`.
- `PATCH /api/admin/users/:id/block` — *(ADMIN)* Block/unblock user account.
- `GET /api/admin/eligibility-rules` / `POST /api/admin/eligibility-rules` — *(ADMIN)* Publish new medically approved eligibility rule version and re-evaluate donors.
- `PATCH /api/admin/reports/:id` — *(ADMIN)* Resolve or dismiss abuse reports.
- `POST /api/reports` — *(AUTH)* Submit abuse/fake-request/privacy report.

## Socket.IO Events
Namespace: `${NEXT_PUBLIC_WS_URL}`
- Client -> Server: `subscribe:request` (`requestId`), `unsubscribe:request` (`requestId`)
- Server -> Client: `request:created`, `donor:notified`, `donor:accepted`, `donor:declined`, `donor:on_the_way`, `donor:cancelled`, `request:escalated`, `request:completed`, `request:cancelled`, `request:expired`
