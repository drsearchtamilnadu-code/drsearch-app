-- One plan covers one Google Business Profile. A person can have several businesses (rows in clients), each with its
-- own plan. users.client_id is the business they are looking at now; client_members is every business they have.
CREATE TABLE IF NOT EXISTS client_members (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, client_id)
);
CREATE INDEX IF NOT EXISTS client_members_client_idx ON client_members(client_id);
INSERT INTO client_members(user_id, client_id) SELECT id, client_id FROM users WHERE client_id IS NOT NULL ON CONFLICT DO NOTHING;

-- Whoever creates a user or changes the open business, the membership row is always there.
CREATE OR REPLACE FUNCTION add_client_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.client_id IS NOT NULL THEN
    INSERT INTO client_members(user_id, client_id) VALUES (NEW.id, NEW.client_id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS users_client_member ON users;
CREATE TRIGGER users_client_member AFTER INSERT OR UPDATE OF client_id ON users FOR EACH ROW EXECUTE FUNCTION add_client_member();

-- Which Google profile a business's plan is for. Kept after Google is disconnected, so the plan can't move to another profile.
CREATE TABLE IF NOT EXISTS plan_profiles (
  client_id uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  google_location_name text NOT NULL,
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (client_id, google_location_name)
);
-- Clients who already manage more than one profile keep all of them.
INSERT INTO plan_profiles(client_id, google_location_name, is_mock)
  SELECT client_id, google_location_name, is_mock FROM business_locations WHERE is_managed ON CONFLICT DO NOTHING;

-- The first-month offer is for a client's first business. Businesses they add later pay the normal price from the start.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS intro_allowed boolean NOT NULL DEFAULT true;

-- Shown at the top of the app, and used to look up the ranking.
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS logo_url text;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS cover_url text;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS locality text;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS place_id text;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS latitude double precision;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS longitude double precision;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS reviews_checked_at timestamptz;
-- When each kind of data may next be read from Google.
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS profile_due_at timestamptz;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS metrics_due_at timestamptz;
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS metrics_error text;

-- Daily numbers from Google's Business Profile Performance API.
CREATE TABLE IF NOT EXISTS location_daily_metrics (
  location_id uuid NOT NULL REFERENCES business_locations(id) ON DELETE CASCADE,
  day date NOT NULL,
  impressions int NOT NULL DEFAULT 0,
  calls int NOT NULL DEFAULT 0,
  directions int NOT NULL DEFAULT 0,
  website_clicks int NOT NULL DEFAULT 0,
  PRIMARY KEY (location_id, day)
);

-- Position of the profile in Google's Places search for a keyword. NULL position: not in the first 60 results.
CREATE TABLE IF NOT EXISTS keyword_ranks (
  location_id uuid NOT NULL REFERENCES business_locations(id) ON DELETE CASCADE,
  keyword text NOT NULL,
  position int,
  checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (location_id, keyword)
);
