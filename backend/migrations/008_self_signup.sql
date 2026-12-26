-- New clients can sign up in the app with Google, then add a mobile number and pay before using the dashboard.
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub text UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text;
-- Clients who signed up themselves must have a running plan. Clients that staff add stay as they are.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS requires_payment boolean NOT NULL DEFAULT false;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS signup_source text NOT NULL DEFAULT 'staff' CHECK (signup_source IN ('staff','google'));

-- Google Play Billing, offered next to Razorpay (Google's user choice billing in India).
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay','google_play','manual'));
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS play_purchase_token text UNIQUE;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS play_product_id text;
