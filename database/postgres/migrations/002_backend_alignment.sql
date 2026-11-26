-- 002: align the core schema (001, Thami) with the v0.2 backend and the Functional Specification.
-- Applied automatically by the backend (python -m app.migrate) after 001.

BEGIN;

-- Sign-in: the zero-cost build uses its own email + password login. B2C stays optional.
ALTER TABLE app.users ALTER COLUMN b2c_subject_id DROP NOT NULL;
ALTER TABLE app.users ADD COLUMN password_hash text;

-- Profile fields the rule engine and Unlock need.
ALTER TABLE app.profiles
    ADD COLUMN experience_months smallint CHECK (experience_months IS NULL OR experience_months BETWEEN 0 AND 600),
    ADD COLUMN been_on_graduate_programme boolean,
    ADD COLUMN certificates text[] NOT NULL DEFAULT '{}';

-- Opportunities: more types (hackathons, courses...), events, scam flag, province, stable slug.
ALTER TABLE app.opportunities DROP CONSTRAINT opportunities_type_check;
ALTER TABLE app.opportunities ADD CONSTRAINT opportunities_type_check CHECK (type IN (
    'job', 'learnership', 'bursary', 'internship', 'funding', 'graduate_programme',
    'hackathon', 'competition', 'short_course', 'workshop', 'volunteering', 'fellowship'));
ALTER TABLE app.opportunities
    ADD COLUMN slug text UNIQUE,
    ADD COLUMN province text,
    ADD COLUMN asks_for_fee boolean NOT NULL DEFAULT false,
    ADD COLUMN starts_on date,
    ADD COLUMN ends_on date,
    ADD COLUMN mode text CHECK (mode IS NULL OR mode IN ('in_person', 'online', 'hybrid')),
    ADD COLUMN cost_zar integer NOT NULL DEFAULT 0 CHECK (cost_zar >= 0);

-- Approved rules and required documents for each advert version. The rule engine reads these;
-- the graph sync mirrors them into Neo4j as (:AdvertVersion)-[:HAS_RULE]->(:Rule).
CREATE TABLE app.rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id uuid NOT NULL,
    advert_version integer NOT NULL,
    kind text NOT NULL CHECK (kind IN (
        'field_of_study', 'qualification', 'min_average', 'employment', 'location', 'age_range',
        'max_experience_months', 'no_previous_graduate_programme', 'certificate', 'skill')),
    operator text NOT NULL,
    value jsonb NOT NULL,
    confidence numeric(4,3) NOT NULL DEFAULT 1 CHECK (confidence BETWEEN 0 AND 1),
    reviewed boolean NOT NULL DEFAULT false,
    FOREIGN KEY (opportunity_id, advert_version)
        REFERENCES app.advert_versions(opportunity_id, version) ON DELETE CASCADE
);
CREATE INDEX rules_version_idx ON app.rules(opportunity_id, advert_version);

CREATE TABLE app.required_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id uuid NOT NULL,
    advert_version integer NOT NULL,
    document_type text NOT NULL,
    max_age_days integer CHECK (max_age_days IS NULL OR max_age_days > 0),
    FOREIGN KEY (opportunity_id, advert_version)
        REFERENCES app.advert_versions(opportunity_id, version) ON DELETE CASCADE
);

-- Reference data, mirrored into Neo4j: SUBFIELD_OF, IN_PROVINCE, TEACHES.
CREATE TABLE app.fields_of_study (
    code text PRIMARY KEY,
    name citext NOT NULL UNIQUE,
    parent_code text REFERENCES app.fields_of_study(code)
);

CREATE TABLE app.areas (
    code text PRIMARY KEY,
    name citext NOT NULL UNIQUE,
    province text NOT NULL
);

CREATE TABLE app.skills (
    code text PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE app.certificates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name citext NOT NULL UNIQUE,
    provider text,
    is_free boolean NOT NULL DEFAULT true,
    cost_zar integer NOT NULL DEFAULT 0 CHECK (cost_zar >= 0),
    duration_hours integer CHECK (duration_hours IS NULL OR duration_hours > 0),
    url text,
    skills text[] NOT NULL DEFAULT '{}'
);

-- Documents: the record can exist before the file is uploaded; more document types.
ALTER TABLE app.documents ALTER COLUMN blob_path DROP NOT NULL;
ALTER TABLE app.documents DROP CONSTRAINT documents_type_check;
ALTER TABLE app.documents ADD CONSTRAINT documents_type_check CHECK (type IN (
    'cv', 'certified_id_copy', 'transcript', 'certificate', 'matric_certificate',
    'proof_of_address', 'business_plan', 'other'));

-- BR-10: one report per person per listing, so one person can't hide a listing alone.
ALTER TABLE app.reports ADD CONSTRAINT reports_one_per_user UNIQUE (user_id, opportunity_id);

-- One preference row per channel (as the ERD says), not one per user.
ALTER TABLE app.notification_preferences DROP CONSTRAINT notification_preferences_user_id_key;
ALTER TABLE app.notification_preferences ADD CONSTRAINT notification_preferences_user_channel UNIQUE (user_id, channel);

-- One match snapshot per user per advert version (NFR-11).
ALTER TABLE app.matches ADD CONSTRAINT matches_one_per_version UNIQUE (user_id, opportunity_id, advert_version);

-- Each reminder is sent once.
ALTER TABLE app.reminders ADD CONSTRAINT reminders_once UNIQUE (saved_item_id, offset_days, channel);

-- System decisions (hidden after 3 reports) have no admin.
ALTER TABLE app.listing_decisions ALTER COLUMN admin_id DROP NOT NULL;

COMMIT;
