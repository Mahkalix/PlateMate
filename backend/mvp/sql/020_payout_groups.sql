ALTER TABLE settlements ADD COLUMN payout_group_id uuid;
ALTER TABLE settlements ADD COLUMN transfer_attempt_id uuid;
ALTER TABLE settlements DROP CONSTRAINT settlements_payout_id_key;
CREATE INDEX settlements_payout ON settlements(payout_id)
  WHERE payout_id IS NOT NULL;
CREATE INDEX settlements_payout_group ON settlements(payout_group_id)
  WHERE payout_group_id IS NOT NULL;
