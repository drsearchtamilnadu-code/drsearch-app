-- Razorpay subscriptions. Razorpay is the source of truth; these rows mirror what its API reports.
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS razorpay_subscription_id text UNIQUE;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS razorpay_status text;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS mode text CHECK (mode IN ('test','live'));
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS amount_inr int;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_status_check;
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN ('pending_payment','active','past_due','paused','cancelled','expired'));

-- Razorpay plans are created on first use. A price change gets a new Razorpay plan; existing subscribers keep theirs.
CREATE TABLE IF NOT EXISTS razorpay_plans (
  mode text NOT NULL CHECK (mode IN ('test','live')),
  plan_code text NOT NULL REFERENCES subscription_plans(code),
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('monthly','annual')),
  amount_inr int NOT NULL,
  razorpay_plan_id text NOT NULL,
  PRIMARY KEY (mode, plan_code, billing_cycle, amount_inr)
);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  razorpay_payment_id text NOT NULL UNIQUE,
  amount_paise int NOT NULL,
  currency text NOT NULL,
  method text,
  paid_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS subscription_payments_sub_idx ON subscription_payments(subscription_id, paid_at DESC);
