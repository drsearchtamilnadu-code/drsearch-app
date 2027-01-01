-- First-month offer: a new client pays intro_price_inr now and the normal monthly price from the second month. NULL switches it off.
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS intro_price_inr int CHECK (intro_price_inr >= 1);
UPDATE subscription_plans SET intro_price_inr = 5 WHERE code = 'starter';
-- For a subscription bought with the offer: what the first month cost, and when the normal price starts.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS intro_amount_inr int;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS starts_at timestamptz;
