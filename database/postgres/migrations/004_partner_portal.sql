-- 004: the recruiter (partner) portal. Partners post listings, applicants who shared their profile
-- show up pre-screened, and every application gets feedback within FEEDBACK_DUE_DAYS of closing.

BEGIN;

-- Partners can ask for N years of work experience (the engine already had a maximum).
ALTER TABLE app.rules DROP CONSTRAINT rules_kind_check;
ALTER TABLE app.rules ADD CONSTRAINT rules_kind_check CHECK (kind IN (
    'field_of_study', 'qualification', 'min_average', 'employment', 'location', 'age_range',
    'max_experience_months', 'min_experience_months', 'no_previous_graduate_programme', 'certificate', 'skill'));

-- What a partner fills in when posting a role.
ALTER TABLE app.opportunities
    ADD COLUMN level text CHECK (level IS NULL OR level IN ('graduate', 'junior', 'intermediate')),
    ADD COLUMN pay text,
    ADD COLUMN duration text,
    ADD COLUMN invited_count integer NOT NULL DEFAULT 0 CHECK (invited_count >= 0);

-- One row per person per listing. The applicant's name, area and match are copied at the moment they
-- apply, after they agreed to share their profile with this partner (BR-13).
CREATE TABLE app.applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app.users(id) ON DELETE CASCADE,
    opportunity_id uuid NOT NULL REFERENCES app.opportunities(id) ON DELETE RESTRICT,
    advert_version integer NOT NULL,
    status text NOT NULL DEFAULT 'submitted'
        CHECK (status IN ('submitted', 'shortlisted', 'interview', 'unsuccessful', 'successful')),
    applicant_name text NOT NULL,
    applicant_area text,
    rules_met smallint NOT NULL DEFAULT 0,
    rules_total smallint NOT NULL DEFAULT 0,
    readiness_pct smallint NOT NULL DEFAULT 0 CHECK (readiness_pct BETWEEN 0 AND 100),
    history text[] NOT NULL DEFAULT '{}',
    interview jsonb,   -- {date, time, duration, mode: teams|meet|in_person, link, place, notes}
    feedback jsonb,    -- {reasons[], message, next_step, given_on, given_by}; required to close
    applied_on date NOT NULL DEFAULT current_date,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT applications_one_per_listing UNIQUE (user_id, opportunity_id)
);
CREATE INDEX applications_opportunity_idx ON app.applications(opportunity_id);

COMMIT;
