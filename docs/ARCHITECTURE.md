# RaktMitra System & Database Architecture

## High-Level System Architecture
1. **Next.js App Router (`apps/web`)**: Responsive UI, OpenStreetMap/Leaflet coarse privacy map, React Hook Form + Zod validation, and Socket.IO client.
2. **Modular Express API (`apps/api`)**: Separated controllers/routes, service logic, security middleware (JWT, RBAC, Helmet, CORS, rate limiting, sanitization), and repository abstraction.
3. **PostgreSQL + PostGIS (`apps/api/prisma`)**: Normalized relational schema with `geography(Point, 4326)` columns and GIST spatial indexes (`ST_DWithin` / `ST_Distance`).
4. **Redis + BullMQ (`apps/api/src/queue`)**: Multi-wave delayed job scheduling (`WAVE_2`, `ESCALATE`, `EXPIRE`) with exponential retry backoff and duplicate notification idempotency keys.
5. **Notification Providers (`apps/api/src/modules/notifications`)**: Unified dispatcher supporting In-App (Socket.IO), Email (Nodemailer SMTP), SMS (Twilio / Webhook), and Web Push (VAPID), transparently recording `SKIPPED_UNCONFIGURED` when external credentials are absent.

## Privacy & Eligibility Guarantees
- Public searches expose only ~1 km coarsened coordinates (`coarse_latitude`, `coarse_longitude`) and masked display names.
- Donor phone numbers remain masked (`+91••••••101`) until an eligible donor explicitly accepts or marks `ON_THE_WAY`.
- Donor medical eligibility is evaluated exclusively against versioned, admin-managed, medically-advisor-approved `EligibilityRules` rows; uncertain donors default to `PENDING_VERIFICATION`.
