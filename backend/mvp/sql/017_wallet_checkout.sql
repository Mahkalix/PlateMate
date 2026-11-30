ALTER TABLE wallet_topups ADD COLUMN checkout_id text UNIQUE;
ALTER TABLE wallet_topups ADD COLUMN payment_flow text NOT NULL DEFAULT 'payment_intent'
 CHECK(payment_flow IN ('payment_intent','checkout'));
