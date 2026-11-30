CREATE TABLE host_applications (
 user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 details jsonb NOT NULL,
 step integer NOT NULL CHECK(step BETWEEN 1 AND 3),
 submitted_at timestamptz,
 terms_version text,
 charter_version text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
