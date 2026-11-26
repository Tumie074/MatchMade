BEGIN;

CREATE SCHEMA IF NOT EXISTS app;

CREATE TABLE app.partners (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organisation text NOT NULL,
    contact_email citext,
    plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'featured', 'premium')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    b2c_subject_id text NOT NULL UNIQUE,
    email citext UNIQUE,
    phone text,
    role text NOT NULL CHECK (role IN ('youth', 'founder', 'partner', 'admin')),
    partner_id uuid REFERENCES app.partners(id) ON DELETE SET NULL,
    consent_given_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);
CREATE INDEX users_partner_id_idx ON app.users(partner_id);

CREATE TABLE app.profiles (
    user_id uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
    qualification_level smallint CHECK (qualification_level BETWEEN 1 AND 10),
    field_of_study text,
    average_pct numeric(5,2) CHECK (average_pct IS NULL OR average_pct BETWEEN 0 AND 100),
    province text,
    area text,
    birth_year smallint CHECK (birth_year IS NULL OR birth_year BETWEEN 1900 AND 2200),
    employment_status text,
    interests text[] NOT NULL DEFAULT '{}',
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_location_idx ON app.profiles(province, area);

CREATE TABLE app.opportunities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id uuid REFERENCES app.partners(id) ON DELETE SET NULL,
    type text NOT NULL CHECK (type IN ('job', 'learnership', 'bursary', 'internship', 'funding', 'graduate_programme')),
    title text NOT NULL,
    organisation text NOT NULL,
    source_url text,
    official_url text,
    closes_on date,
    verified_on date,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'live', 'hidden', 'blocked', 'closed')),
    current_advert_version integer NOT NULL DEFAULT 1 CHECK (current_advert_version > 0),
    graph_opportunity_id uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX opportunities_status_closes_idx ON app.opportunities(status, closes_on);

CREATE TABLE app.advert_versions (
    opportunity_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    version integer NOT NULL CHECK (version > 0),
    advert_text text NOT NULL,
    verified_on date,
    extracted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (opportunity_id, version)
);
ALTER TABLE app.opportunities
    ADD CONSTRAINT opportunities_current_advert_version_fk
    FOREIGN KEY (id, current_advert_version)
    REFERENCES app.advert_versions(opportunity_id, version)
    DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE app.advert_extractions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id uuid NOT NULL,
    advert_version integer NOT NULL,
    rules jsonb NOT NULL DEFAULT '{}',
    confidence numeric(4,3) CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
    review_status text NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft', 'approved', 'rejected')),
    extracted_at timestamptz NOT NULL DEFAULT now(),
    reviewed_by uuid REFERENCES app.users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    FOREIGN KEY (opportunity_id, advert_version)
        REFERENCES app.advert_versions(opportunity_id, version) ON DELETE RESTRICT
);
CREATE INDEX advert_extractions_version_idx ON app.advert_extractions(opportunity_id, advert_version);

CREATE TABLE app.notification_preferences (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL UNIQUE REFERENCES app.users(id) ON DELETE CASCADE,
    channel text NOT NULL DEFAULT 'push' CHECK (channel IN ('push', 'email', 'ics')),
    reminders_enabled boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
    type text NOT NULL CHECK (type IN ('cv', 'certified_id_copy', 'transcript', 'certificate', 'other')),
    blob_path text NOT NULL,
    certified_on date,
    uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX documents_user_id_idx ON app.documents(user_id);

CREATE TABLE app.consent_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE RESTRICT,
    purpose text NOT NULL CHECK (purpose IN ('popia_processing', 'partner_share')),
    opportunity_id uuid REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    policy_version text NOT NULL,
    granted_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz
);
CREATE INDEX consent_records_user_id_idx ON app.consent_records(user_id);

CREATE TABLE app.saved_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
    opportunity_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    saved_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, opportunity_id)
);
CREATE INDEX saved_items_user_id_idx ON app.saved_items(user_id);

CREATE TABLE app.reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE RESTRICT,
    reason text NOT NULL,
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.listing_decisions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    opportunity_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    admin_id uuid NOT NULL REFERENCES app.users(id) ON DELETE RESTRICT,
    decision text NOT NULL CHECK (decision IN ('publish', 'edit', 'block', 'hide')),
    reason text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.matches (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
    opportunity_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    advert_version integer NOT NULL,
    result text NOT NULL CHECK (result IN ('yes', 'no', 'check_needed')),
    rules_met jsonb NOT NULL DEFAULT '[]',
    rules_failed jsonb NOT NULL DEFAULT '[]',
    readiness_pct numeric(5,2) CHECK (readiness_pct IS NULL OR readiness_pct BETWEEN 0 AND 100),
    computed_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (opportunity_id, advert_version)
        REFERENCES app.advert_versions(opportunity_id, version) ON DELETE RESTRICT
);
CREATE INDEX matches_user_computed_idx ON app.matches(user_id, computed_at DESC);
CREATE INDEX matches_opportunity_idx ON app.matches(opportunity_id);

CREATE TABLE app.reminders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    saved_item_id uuid NOT NULL REFERENCES app.saved_items(id) ON DELETE CASCADE,
    remind_on date NOT NULL,
    offset_days smallint NOT NULL CHECK (offset_days IN (1, 3, 7)),
    channel text NOT NULL CHECK (channel IN ('push', 'email', 'ics')),
    sent_at timestamptz
);
CREATE INDEX reminders_remind_on_idx ON app.reminders(remind_on) WHERE sent_at IS NULL;

CREATE TABLE app.graph_sync_outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type text NOT NULL CHECK (aggregate_type = 'opportunity'),
    aggregate_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    event_type text NOT NULL CHECK (event_type IN ('opportunity.published', 'opportunity.updated', 'opportunity.hidden', 'opportunity.blocked', 'opportunity.closed')),
    payload jsonb NOT NULL DEFAULT '{}',
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'processed', 'failed')),
    attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    last_error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    processed_at timestamptz
);
CREATE INDEX graph_sync_outbox_pending_idx ON app.graph_sync_outbox(status, created_at) WHERE status IN ('pending', 'failed');

COMMIT;
