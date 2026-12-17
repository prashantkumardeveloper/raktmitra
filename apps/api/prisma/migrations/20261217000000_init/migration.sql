-- Enable PostGIS extension for geospatial distance & radius matching
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enums
CREATE TYPE "UserRole" AS ENUM ('DONOR', 'REQUESTER', 'HOSPITAL', 'ADMIN');
CREATE TYPE "BloodGroup" AS ENUM ('A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG');
CREATE TYPE "BloodComponent" AS ENUM ('RBC', 'PLASMA', 'PLATELETS');
CREATE TYPE "UrgencyLevel" AS ENUM ('CRITICAL', 'URGENT', 'STANDARD');
CREATE TYPE "RequestStatus" AS ENUM ('OPEN', 'WAVE_1', 'WAVE_2', 'ESCALATED', 'MATCHED', 'COMPLETED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "MatchStatus" AS ENUM ('NOTIFIED', 'ACCEPTED', 'ON_THE_WAY', 'DECLINED', 'CANCELLED', 'COMPLETED', 'EXPIRED');
CREATE TYPE "EligibilityStatus" AS ENUM ('ELIGIBLE', 'PENDING_VERIFICATION', 'INELIGIBLE_AGE', 'INELIGIBLE_INTERVAL', 'TEMPORARILY_DEFERRED');
CREATE TYPE "HospitalVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'SMS', 'PUSH');
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'SKIPPED_UNCONFIGURED', 'FAILED');
CREATE TYPE "ReportCategory" AS ENUM ('SPAM', 'FAKE_REQUEST', 'ABUSIVE_BEHAVIOR', 'PRIVACY_CONCERN', 'OTHER');
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "email" VARCHAR(180) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "role" "UserRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "blocked_reason" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "donor_profiles" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "blood_group" "BloodGroup" NOT NULL,
    "date_of_birth" TIMESTAMP(3) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "area_label" VARCHAR(120) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "coarse_latitude" DOUBLE PRECISION NOT NULL,
    "coarse_longitude" DOUBLE PRECISION NOT NULL,
    "location_geog" geography(Point,4326),
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "last_donation_date" TIMESTAMP(3),
    "is_first_time_donor_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "medical_info_verified" BOOLEAN NOT NULL DEFAULT true,
    "temporary_deferral_until" TIMESTAMP(3),
    "deferral_reason" VARCHAR(240),
    "eligibility_status" "EligibilityStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "eligibility_rule_version" INTEGER,
    "eligibility_evaluated_at" TIMESTAMP(3),
    "historical_response_rate" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    "total_donations_count" INTEGER NOT NULL DEFAULT 0,
    "push_subscription_json" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "donor_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "patient_profiles" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "relation_to_patient" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "patient_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "hospitals" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "hospital_name" VARCHAR(160) NOT NULL,
    "registration_number" VARCHAR(80) NOT NULL,
    "blood_bank_license_no" VARCHAR(80),
    "address" VARCHAR(250) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "location_geog" geography(Point,4326),
    "verification_status" "HospitalVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verified_at" TIMESTAMP(3),
    "verified_by_admin_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "hospitals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "blood_requests" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "requester_id" UUID NOT NULL,
    "hospital_id" UUID,
    "patient_name" VARCHAR(120) NOT NULL,
    "blood_group" "BloodGroup" NOT NULL,
    "component" "BloodComponent" NOT NULL DEFAULT 'RBC',
    "units_required" INTEGER NOT NULL,
    "hospital_name" VARCHAR(160) NOT NULL,
    "hospital_address" VARCHAR(250) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "location_geog" geography(Point,4326),
    "required_date" TIMESTAMP(3) NOT NULL,
    "urgency" "UrgencyLevel" NOT NULL,
    "attendant_name" VARCHAR(120) NOT NULL,
    "attendant_phone" VARCHAR(20) NOT NULL,
    "notes" TEXT,
    "hospital_verified" BOOLEAN NOT NULL DEFAULT false,
    "status" "RequestStatus" NOT NULL DEFAULT 'OPEN',
    "current_wave" INTEGER NOT NULL DEFAULT 1,
    "search_radius_km" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "duplicate_fingerprint" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "blood_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "donor_matches" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "request_id" UUID NOT NULL,
    "donor_profile_id" UUID NOT NULL,
    "wave_number" INTEGER NOT NULL,
    "distance_km" DOUBLE PRECISION NOT NULL,
    "ranking_score" DOUBLE PRECISION NOT NULL,
    "ranking_model" VARCHAR(60) NOT NULL DEFAULT 'rule-based-v1',
    "status" "MatchStatus" NOT NULL DEFAULT 'NOTIFIED',
    "contact_revealed" BOOLEAN NOT NULL DEFAULT false,
    "response_note" VARCHAR(300),
    "notified_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "on_the_way_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "donor_matches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "donations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "donor_profile_id" UUID NOT NULL,
    "request_id" UUID,
    "blood_group" "BloodGroup" NOT NULL,
    "units_donated" INTEGER NOT NULL DEFAULT 1,
    "hospital_name" VARCHAR(160) NOT NULL,
    "donated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eligibility_rule_version" INTEGER,
    "verified_by_hospital" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "donations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "eligibility_rules" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "version" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "min_age_years" INTEGER NOT NULL,
    "max_age_years" INTEGER NOT NULL,
    "min_donation_interval_days" INTEGER NOT NULL,
    "approved_by_medical_advisor" VARCHAR(120) NOT NULL,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_admin_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "eligibility_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "request_id" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
    "wave_number" INTEGER NOT NULL DEFAULT 1,
    "idempotency_key" VARCHAR(160) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" TEXT NOT NULL,
    "provider_meta" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "reports" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "reporter_id" UUID NOT NULL,
    "target_user_id" UUID,
    "request_id" UUID,
    "category" "ReportCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "admin_notes" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "actor_user_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(80),
    "metadata" JSONB,
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_consents" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "consent_type" VARCHAR(80) NOT NULL,
    "consent_version" VARCHAR(32) NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,
    "data_retention_days" INTEGER NOT NULL DEFAULT 365,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    CONSTRAINT "user_consents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(180) NOT NULL,
    "subject" VARCHAR(150) NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- Unique & B-tree Indexes
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
CREATE INDEX "users_role_is_active_is_blocked_idx" ON "users"("role", "is_active", "is_blocked");

CREATE UNIQUE INDEX "donor_profiles_user_id_key" ON "donor_profiles"("user_id");
CREATE INDEX "donor_profiles_blood_group_is_available_eligibility_status_idx" ON "donor_profiles"("blood_group", "is_available", "eligibility_status");
CREATE INDEX "donor_profiles_city_idx" ON "donor_profiles"("city");

CREATE UNIQUE INDEX "patient_profiles_user_id_key" ON "patient_profiles"("user_id");

CREATE UNIQUE INDEX "hospitals_user_id_key" ON "hospitals"("user_id");
CREATE UNIQUE INDEX "hospitals_registration_number_key" ON "hospitals"("registration_number");
CREATE INDEX "hospitals_city_verification_status_idx" ON "hospitals"("city", "verification_status");

CREATE INDEX "blood_requests_status_blood_group_city_idx" ON "blood_requests"("status", "blood_group", "city");
CREATE INDEX "blood_requests_duplicate_fingerprint_created_at_idx" ON "blood_requests"("duplicate_fingerprint", "created_at");
CREATE INDEX "blood_requests_requester_id_idx" ON "blood_requests"("requester_id");

CREATE UNIQUE INDEX "donor_matches_request_id_donor_profile_id_key" ON "donor_matches"("request_id", "donor_profile_id");
CREATE INDEX "donor_matches_donor_profile_id_status_idx" ON "donor_matches"("donor_profile_id", "status");
CREATE INDEX "donor_matches_request_id_status_idx" ON "donor_matches"("request_id", "status");

CREATE INDEX "donations_donor_profile_id_donated_at_idx" ON "donations"("donor_profile_id", "donated_at");

CREATE UNIQUE INDEX "eligibility_rules_version_key" ON "eligibility_rules"("version");
CREATE INDEX "eligibility_rules_is_active_version_idx" ON "eligibility_rules"("is_active", "version");

CREATE UNIQUE INDEX "notifications_idempotency_key_key" ON "notifications"("idempotency_key");
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");
CREATE INDEX "notifications_request_id_wave_number_idx" ON "notifications"("request_id", "wave_number");

CREATE INDEX "reports_status_created_at_idx" ON "reports"("status", "created_at");
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
CREATE INDEX "user_consents_user_id_consent_type_idx" ON "user_consents"("user_id", "consent_type");

-- PostGIS Spatial GIST Indexes for fast radius matching
CREATE INDEX "donor_profiles_location_geog_gist_idx" ON "donor_profiles" USING GIST ("location_geog");
CREATE INDEX "hospitals_location_geog_gist_idx" ON "hospitals" USING GIST ("location_geog");
CREATE INDEX "blood_requests_location_geog_gist_idx" ON "blood_requests" USING GIST ("location_geog");

-- Foreign Keys
ALTER TABLE "donor_profiles" ADD CONSTRAINT "donor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "patient_profiles" ADD CONSTRAINT "patient_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "hospitals" ADD CONSTRAINT "hospitals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "hospitals"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "donor_matches" ADD CONSTRAINT "donor_matches_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "blood_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "donor_matches" ADD CONSTRAINT "donor_matches_donor_profile_id_fkey" FOREIGN KEY ("donor_profile_id") REFERENCES "donor_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_profile_id_fkey" FOREIGN KEY ("donor_profile_id") REFERENCES "donor_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "donations" ADD CONSTRAINT "donations_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "blood_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "blood_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "reports" ADD CONSTRAINT "reports_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "blood_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
