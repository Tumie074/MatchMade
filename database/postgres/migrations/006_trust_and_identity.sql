-- 006: trust and identity.
--  * Partners are verified by a Match Made reviewer (CIPC registration number, website, contact email)
--    before their listings go live; until then every listing they post waits in the review queue.
--  * "Sign in with Google": the Google account ID (the token's `sub`) linked to a user.
--  * An optional profile photo, encrypted at rest like the introduction video (see app/crypto.py).

BEGIN;

ALTER TABLE app.partners
    ADD COLUMN registration_number text
        CHECK (registration_number IS NULL OR registration_number ~ '^[0-9]{4}/[0-9]{6}/[0-9]{2}$'),
    ADD COLUMN website text,
    ADD COLUMN verified_at timestamptz,
    ADD COLUMN verified_by uuid REFERENCES app.users(id) ON DELETE SET NULL,
    ADD COLUMN verification_notes text;

ALTER TABLE app.users ADD COLUMN google_sub text UNIQUE;

CREATE TABLE app.profile_photos (
    user_id uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
    content_type text NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    data bytea NOT NULL,
    size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152),
    created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
