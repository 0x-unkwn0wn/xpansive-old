CREATE TABLE personal_api_token (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz
);

CREATE INDEX personal_api_token_active_hash_idx
  ON personal_api_token (token_hash)
  WHERE revoked_at IS NULL;
CREATE INDEX personal_api_token_owner_idx ON personal_api_token (user_id, created_at DESC);
