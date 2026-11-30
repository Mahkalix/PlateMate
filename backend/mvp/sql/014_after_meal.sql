ALTER TABLE reviews ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE meal_feedback (
 booking_id uuid PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE meal_tips (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
 guest_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 host_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 cents integer NOT NULL CHECK(cents BETWEEN 1 AND 100000),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE wallet_entries DROP CONSTRAINT wallet_entries_kind_check;
ALTER TABLE wallet_entries DROP CONSTRAINT wallet_entries_check;
ALTER TABLE wallet_entries ADD CHECK(kind IN ('credit','payment','refund','tip'));
ALTER TABLE wallet_entries ADD CHECK((kind IN ('payment','tip') AND cents<0) OR (kind NOT IN ('payment','tip') AND cents>0));
CREATE TABLE meal_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slot_id uuid NOT NULL REFERENCES context_slots(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(slot_id,author_id)
);
