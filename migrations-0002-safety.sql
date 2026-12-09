-- Run once on a database created before the safety features:
--   npx wrangler d1 execute scancarrot --remote --file migrations-0002-safety.sql
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN locked_reason TEXT;
ALTER TABLE codes ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE codes ADD COLUMN blocked_reason TEXT;
ALTER TABLE codes ADD COLUMN checked_at INTEGER;
-- Safety: public reports and an activity log
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  contact TEXT,
  reporter TEXT NOT NULL,          -- salted daily hash, never the raw IP
  dismissed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reports_code ON reports(code_id, created_at);

CREATE TABLE IF NOT EXISTS abuse_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,              -- link_refused | code_blocked | user_locked | code_unblocked | user_unlocked
  code_id TEXT,
  user_id TEXT,
  detail TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS abuse_user ON abuse_events(user_id, kind, created_at);
