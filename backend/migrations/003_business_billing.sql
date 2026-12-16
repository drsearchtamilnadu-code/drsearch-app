-- Business information shown in the app. Google profile fields sync only where the official API supports it.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS website text;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS description text CHECK (char_length(description) <= 750);

-- Subscription plans (prices editable by admin later). Payments are not connected yet.
CREATE TABLE IF NOT EXISTS subscription_plans (
  code text PRIMARY KEY,
  name text NOT NULL,
  monthly_price_inr int NOT NULL,
  annual_price_inr int NOT NULL,
  location_limit int NOT NULL,
  features text[] NOT NULL,
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);
INSERT INTO subscription_plans(code, name, monthly_price_inr, annual_price_inr, location_limit, features, sort) VALUES
 ('starter', 'Starter', 999, 9990, 1, ARRAY['1 business location','Review monitoring','AI reply generation','Basic post management'], 1),
 ('growth', 'Growth', 2499, 24990, 3, ARRAY['Up to 3 locations','Automatic review replies','Post scheduling','AI service assistant','AI keyword assistant','Monthly reports'], 2),
 ('premium', 'Premium', 4999, 49990, 10, ARRAY['Up to 10 locations','Advanced automation','AI keyword assistant','Advanced reporting','Priority support'], 3)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  plan_code text NOT NULL REFERENCES subscription_plans(code),
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('monthly','annual')),
  status text NOT NULL CHECK (status IN ('pending_payment','active','past_due','cancelled','expired')),
  current_period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscriptions_client_idx ON subscriptions(client_id, created_at DESC);
