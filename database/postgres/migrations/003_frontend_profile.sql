-- 003: profile and reminder fields used by the youth app (Hlayi's frontend).

BEGIN;

ALTER TABLE app.profiles
    ADD COLUMN display_name text,
    ADD COLUMN qualification_title text,
    ADD COLUMN skills text[] NOT NULL DEFAULT '{}',   -- skill codes the user says they have
    ADD COLUMN goals text[] NOT NULL DEFAULT '{}';    -- "I want to become..." goal codes

-- How many days before a closing date each channel reminds (BR-11 default 7, 3, 1).
ALTER TABLE app.notification_preferences
    ADD COLUMN offsets_days smallint[] NOT NULL DEFAULT '{7,3,1}';

COMMIT;
