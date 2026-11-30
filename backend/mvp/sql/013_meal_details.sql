ALTER TABLE contexts ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE contexts ADD COLUMN source_draft_id uuid UNIQUE;

CREATE TABLE meal_drafts (
 id uuid PRIMARY KEY,
 host_id uuid NOT NULL REFERENCES host_profiles(user_id) ON DELETE CASCADE,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX meal_drafts_host ON meal_drafts(host_id,updated_at DESC);
