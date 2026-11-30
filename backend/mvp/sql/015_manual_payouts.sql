-- Preserve payouts already queued by the previous automatic workflow.
ALTER TABLE settlements ADD COLUMN payout_requested boolean NOT NULL DEFAULT true;
ALTER TABLE settlements ALTER COLUMN payout_requested SET DEFAULT false;
