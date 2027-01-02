-- The offer is now a short trial: a new client pays intro_price_inr for intro_days days, then the normal monthly price.
-- Either column empty switches the offer off.
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS intro_days int CHECK (intro_days >= 1);
UPDATE subscription_plans SET intro_days = 3 WHERE code = 'starter';
-- Empty on subscriptions bought with the earlier offer, whose intro lasted a whole month. Their dates stay as they are.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS intro_days int;
