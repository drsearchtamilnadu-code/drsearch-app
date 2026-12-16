ALTER TABLE google_accounts ADD COLUMN IF NOT EXISTS last_error text;
ALTER TABLE google_accounts ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;
ALTER TABLE oauth_tokens ALTER COLUMN refresh_token_enc DROP NOT NULL;
