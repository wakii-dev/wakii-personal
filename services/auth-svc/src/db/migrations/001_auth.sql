-- 001_auth.sql — Slice 2 identity (master plan §15 Slice 2, Task 1 Step 1).
--
-- Target state theo brief: auth.users có firebase_uid (join key transition),
-- email_verified, locale, deleted_at; password_hash nullable (SSO-only);
-- bảng auth.sessions (refresh 30d), auth.roles, auth.audit_events (§3.9).
--
-- ⚠️ Viết dạng TIẾN HOÁ idempotent chứ không CREATE TABLE auth.users nguyên bản
-- trong brief: schema auth ĐÃ có users (0000_init.sql — epic auth-real) trên
-- mọi DB đang sống (compose volume + CI). ALTER ... IF NOT EXISTS giữ fresh DB
-- (0000 → 001) và DB cũ cùng một end state. Khác biệt so với DDL brief:
--  • display_name GIỮ notNull (brief để null) — register/seed của auth-real
--    đang dựa vào đó; import đã fallback non-null. Cột mới = đúng brief.
--  • sessions/roles FK ON DELETE CASCADE (brief không ghi) — mirror 0000_init
--    (user xoá thì session/vai theo, không để row mồ côi).
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS firebase_uid text;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'vi';
ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE auth.users ALTER COLUMN password_hash DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_unique ON auth.users (firebase_uid);

CREATE TABLE IF NOT EXISTS auth.sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_refresh_token_hash_unique ON auth.sessions (refresh_token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON auth.sessions (user_id);

CREATE TABLE IF NOT EXISTS auth.roles (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS auth.audit_events (
  id bigserial PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor text,
  action text,
  target text,
  before jsonb,
  after jsonb
);
