-- 014_auth_token_denylist.sql — server-side logout.
--
-- Access tokens are stateless JWTs, so "logging out" means denying the
-- presented token server-side until its natural expiry. POST /api/v1/auth/
-- logout stores a SHA-256 hash of the raw token (never the token itself);
-- requireAuth rejects any token found here. Expired rows are pruned on each
-- logout, so the table stays tiny.

CREATE TABLE IF NOT EXISTS auth_token_denylist (
  token_hash CHAR(64) PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supports the "prune expired rows" sweep on logout.
CREATE INDEX IF NOT EXISTS auth_token_denylist_expiry_idx
  ON auth_token_denylist (expires_at);