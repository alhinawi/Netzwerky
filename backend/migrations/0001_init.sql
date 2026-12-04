-- from 0001_init.sql
-- Menscheny API schema (Cloudflare D1 / SQLite)
-- Accounts + per-user learning progress synced from the site's localStorage blob.

CREATE TABLE IF NOT EXISTS nw_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Login tokens. Only the SHA-256 of the token is stored.
CREATE TABLE IF NOT EXISTS nw_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES nw_users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS nw_idx_sessions_user ON nw_sessions(user_id);

-- Same JSON the site keeps in localStorage ("menschen local progress"), one row per learner.
-- Written once at registration (migration of the guest's local progress), then kept in sync.
CREATE TABLE IF NOT EXISTS nw_progress (
  user_id INTEGER PRIMARY KEY REFERENCES nw_users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- from 0002_google_oauth.sql
-- Google OAuth sign-in: link a Google identity to a user account, plus
-- one-time redirect states for the authorization-code flow.
-- Users who register via Google have an empty password_hash (password login
-- stays impossible for them until they set a password).

ALTER TABLE nw_users ADD COLUMN google_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS nw_idx_users_google_sub ON nw_users(google_sub) WHERE google_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS nw_oauth_states (
  state TEXT PRIMARY KEY,
  origin TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- from 0003_avatar.sql
-- Profile photo. Stores either an uploaded data URL or the Google profile
-- picture URL captured at sign-in. NULL means show the neutral placeholder.
ALTER TABLE nw_users ADD COLUMN avatar TEXT;

-- from 0004_google_avatar.sql
-- Keep the Google profile picture URL separate from the chosen avatar, so a
-- learner who uploaded a custom photo can switch back to their Google photo.
ALTER TABLE nw_users ADD COLUMN google_avatar TEXT;

-- from 0005_verify_email.sql
-- Email verification for password sign-ups. Google sign-ins count as verified
-- because Google has already checked the inbox. Additive only.
ALTER TABLE nw_users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
CREATE TABLE nw_email_verification_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES nw_users(id),
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS nw_idx_email_verification_tokens_user ON nw_email_verification_tokens(user_id);

-- from 0006_leaderboard_score.sql
-- Bounded leaderboard reads: denormalized per-user score = count of
-- checked-off exercises (done-* flags) in the learner's synced progress
-- blob. Maintained on every progress write (saveProgress) and backfilled
-- once for existing users by scripts/backfill-scores.mjs.
--
-- Before this, GET /api/leaderboard joined users LEFT JOIN progress and
-- parsed every progress blob in the worker on every view: rows read grew
-- with total users, and CPU with total blob bytes. After: an indexed
-- top-N (LIMIT 11) plus two owner rows per board view.
--
-- Additive only. score_updated_at NULL marks users the backfill has not
-- scored yet; the script skips anyone already scored, so live writes and
-- re-runs are safe.

ALTER TABLE nw_users ADD COLUMN score INTEGER NOT NULL DEFAULT 0;
ALTER TABLE nw_users ADD COLUMN score_updated_at TEXT;

-- Serves ORDER BY score DESC, id ASC LIMIT n and the per-viewer rank count
-- (range scan over score) without touching the table.
CREATE INDEX IF NOT EXISTS nw_idx_users_score ON nw_users(score DESC, id ASC);
