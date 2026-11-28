-- 005: an optional short introduction video on the young person's profile.
-- Only partners whose listing the person applied to (with partner_share consent, BR-13) can watch it.
-- Deleted with the account (POPIA) and whenever the person removes or replaces it.

BEGIN;

CREATE TABLE app.intro_videos (
    user_id uuid PRIMARY KEY REFERENCES app.users(id) ON DELETE CASCADE,
    content_type text NOT NULL CHECK (content_type IN ('video/webm', 'video/mp4', 'video/quicktime')),
    data bytea NOT NULL,
    size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 20971520),
    created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
