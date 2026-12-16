-- DR.SEARCH core schema (Phase 2-4). Additive only; later phases add billing tables.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_name text NOT NULL,
  business_category text,
  city text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clients_org_idx ON clients(organization_id);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('super_admin','employee','client')),
  client_id uuid REFERENCES clients(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_user_has_client CHECK (role <> 'client' OR client_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS client_assignments (
  employee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, client_id)
);

CREATE TABLE IF NOT EXISTS google_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  google_account_name text NOT NULL,          -- e.g. accounts/123
  display_name text,
  status text NOT NULL DEFAULT 'connected'
    CHECK (status IN ('connected','authorization_expired','permission_revoked','api_error')),
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, google_account_name)
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  google_account_id uuid PRIMARY KEY REFERENCES google_accounts(id) ON DELETE CASCADE,
  refresh_token_enc text NOT NULL,            -- AES-256-GCM, never returned by the API
  access_token_enc text,
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS business_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  google_account_id uuid REFERENCES google_accounts(id) ON DELETE SET NULL,
  google_location_name text NOT NULL,         -- e.g. locations/456
  title text NOT NULL,
  category text,
  address text,
  is_managed boolean NOT NULL DEFAULT true,
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, google_location_name)
);
CREATE INDEX IF NOT EXISTS locations_client_idx ON business_locations(client_id);

CREATE TABLE IF NOT EXISTS business_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES business_locations(id) ON DELETE CASCADE,
  google_review_name text NOT NULL,
  reviewer_name text,
  star_rating int CHECK (star_rating BETWEEN 1 AND 5),
  comment text,
  review_time timestamptz,
  reply_status text NOT NULL DEFAULT 'pending'
    CHECK (reply_status IN ('pending','draft','awaiting_approval','published','failed','skipped')),
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (location_id, google_review_name)
);
CREATE INDEX IF NOT EXISTS reviews_location_idx ON business_reviews(location_id, review_time DESC);

CREATE TABLE IF NOT EXISTS review_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES business_reviews(id) ON DELETE CASCADE,
  reply_text text NOT NULL,
  source text NOT NULL CHECK (source IN ('ai','manual')),
  status text NOT NULL CHECK (status IN ('draft','awaiting_approval','published','failed','rejected')),
  needs_review_reason text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  api_response jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Only one published reply per review: prevents duplicate replies.
CREATE UNIQUE INDEX IF NOT EXISTS one_published_reply ON review_replies(review_id) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS review_reply_settings (
  client_id uuid PRIMARY KEY REFERENCES clients(id) ON DELETE CASCADE,
  auto_reply boolean NOT NULL DEFAULT false,
  reply_positive boolean NOT NULL DEFAULT true,
  reply_neutral boolean NOT NULL DEFAULT true,
  reply_negative boolean NOT NULL DEFAULT false,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en','ta')),
  tone text NOT NULL DEFAULT 'friendly',
  max_length int NOT NULL DEFAULT 600 CHECK (max_length BETWEEN 100 AND 4000),
  business_instructions text NOT NULL DEFAULT '',
  restricted_phrases text[] NOT NULL DEFAULT '{}',
  approval_for_sensitive boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id bigserial PRIMARY KEY,
  client_id uuid REFERENCES clients(id) ON DELETE SET NULL,
  feature text NOT NULL,
  model text NOT NULL,
  input_tokens int NOT NULL,
  output_tokens int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_client_idx ON ai_usage(client_id, created_at);

CREATE TABLE IF NOT EXISTS app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
