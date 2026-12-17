-- Phase 5 and 6: Google posts (AI drafted, scheduled), keyword suggestions, and a cache of each location's services.

CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  location_id uuid NOT NULL REFERENCES business_locations(id) ON DELETE CASCADE,
  topic_type text NOT NULL DEFAULT 'STANDARD' CHECK (topic_type IN ('STANDARD','EVENT','OFFER')),
  summary text NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 1500),
  cta_type text CHECK (cta_type IN ('BOOK','ORDER','SHOP','LEARN_MORE','SIGN_UP','CALL')),
  cta_url text,
  event_title text,
  event_start timestamptz,
  event_end timestamptz,
  offer_coupon text,
  offer_terms text,
  media_url text,
  brief text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','scheduled','publishing','published','failed')),
  needs_review_reason text,          -- set when the AI draft failed a safety check; must be edited or approved by a person
  scheduled_at timestamptz,
  published_at timestamptz,
  google_post_name text,
  search_url text,
  error text,
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('ai','manual')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_by uuid REFERENCES users(id) ON DELETE SET NULL,
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS posts_client_idx ON posts(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_due_idx ON posts(scheduled_at) WHERE status = 'scheduled';

CREATE TABLE IF NOT EXISTS keyword_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  keyword text NOT NULL CHECK (char_length(keyword) BETWEEN 2 AND 80),
  kind text NOT NULL CHECK (kind IN ('service','problem','local','audience')),
  placement text NOT NULL CHECK (placement IN ('description','service','post')),
  reason text,
  selected boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS keyword_unique ON keyword_suggestions(client_id, lower(keyword));

-- Last known copy of a location's Services section, as read from Google.
CREATE TABLE IF NOT EXISTS location_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id uuid NOT NULL REFERENCES business_locations(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  description text,
  service_type_id text,              -- set for Google's predefined (structured) services
  category text,
  position int NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS location_services_loc_idx ON location_services(location_id, position);
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS primary_category_name text;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS services_synced_at timestamptz;
