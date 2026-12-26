-- DR.SEARCH sells one plan: 999 rupees a month. A NULL yearly price means the plan has no yearly option.
ALTER TABLE subscription_plans ALTER COLUMN annual_price_inr DROP NOT NULL;
UPDATE subscription_plans SET annual_price_inr = NULL WHERE code = 'starter';
-- Remove the other plans. One that a subscription or Razorpay plan still refers to is only hidden, so its history stays.
UPDATE subscription_plans SET active = false WHERE code IN ('growth', 'premium');
DELETE FROM subscription_plans p WHERE p.code IN ('growth', 'premium')
  AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.plan_code = p.code)
  AND NOT EXISTS (SELECT 1 FROM razorpay_plans r WHERE r.plan_code = p.code);
