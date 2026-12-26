-- Phones that allowed notifications. One row per phone: signing in as someone else on it moves the row.
CREATE TABLE IF NOT EXISTS push_devices (
  token text PRIMARY KEY,                     -- Expo push token
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_devices_user_idx ON push_devices(user_id);

-- Messages the admin sent. client_id NULL means every client.
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  client_id uuid REFERENCES clients(id) ON DELETE CASCADE,
  request_id text NOT NULL,                   -- made by the app, so a retried Send never sends twice
  title text NOT NULL,
  body text NOT NULL,
  devices int NOT NULL DEFAULT 0,
  sent int NOT NULL DEFAULT 0,
  failed int NOT NULL DEFAULT 0,
  error text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,                    -- NULL while it is still going out
  UNIQUE (organization_id, request_id)
);
CREATE INDEX IF NOT EXISTS notifications_org_idx ON notifications(organization_id, created_at DESC);

-- Expo's receipt IDs, kept only until the delivery result is read (Expo keeps results for 24 hours).
CREATE TABLE IF NOT EXISTS push_receipts (
  id text PRIMARY KEY,
  token text NOT NULL,
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
