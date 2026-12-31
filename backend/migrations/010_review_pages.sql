-- "Get reviews": one public customer page per Google location, opened from a QR code or link.
-- Keyed by Google's location name, not our location row: disconnecting and reconnecting Google deletes and
-- recreates business_locations, and a printed QR code must keep working through that.
CREATE TABLE IF NOT EXISTS review_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  google_location_name text NOT NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),  -- never changes once created
  title text NOT NULL,
  google_review_url text,
  services text[] NOT NULL DEFAULT '{}',
  topics text[] NOT NULL DEFAULT '{}',   -- neutral topics; the customer marks each one good or could be better
  areas text[] NOT NULL DEFAULT '{}',
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, google_location_name)
);

-- Counts only. What customers answer or write is never stored.
CREATE TABLE IF NOT EXISTS review_page_events (
  id bigserial PRIMARY KEY,
  page_id uuid NOT NULL REFERENCES review_pages(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('open','draft','google')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS review_page_events_idx ON review_page_events(page_id, created_at);
