-- Google approved Business Profile API access for Cloud project 1043352127809 on 1 January 2027 (case 8-0809000042711).
-- Record it on the admin checklist without overwriting anything an admin already saved.
INSERT INTO app_settings(key, value) VALUES ('google_api', '{}'::jsonb) ON CONFLICT (key) DO NOTHING;
UPDATE app_settings
   SET value = value || '{"approvalStatus": "approved"}'::jsonb
             || CASE WHEN COALESCE(value->>'cloudProjectId', '') = '' THEN '{"cloudProjectId": "1043352127809"}'::jsonb ELSE '{}'::jsonb END,
       updated_at = now()
 WHERE key = 'google_api' AND COALESCE(value->>'approvalStatus', 'not_applied') = 'not_applied';
