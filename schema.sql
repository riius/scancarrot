-- OnceQR database schema (Cloudflare D1 / SQLite)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  credits INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',   -- active | locked
  locked_reason TEXT,
  brand_json TEXT,                 -- saved logo, colours and style for new codes
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_tokens_email ON login_tokens(email, created_at);

CREATE TABLE IF NOT EXISTS codes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,              -- url | links | contact
  title TEXT NOT NULL DEFAULT '',
  destination TEXT,                -- for kind=url
  page_json TEXT,                  -- for links / contact pages
  design_json TEXT,                -- saved look, so the code can be re-downloaded
  scans INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',   -- active | blocked
  blocked_reason TEXT,
  checked_at INTEGER,                      -- last safety re-check
  rules_json TEXT,                         -- schedule, start/end, scan cap, pause, ended page, UTM
  pin_hash TEXT,                           -- sha256("<id>:<pin>"), never sent to the browser
  folder TEXT,
  tags TEXT,                               -- comma-separated, lower case
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS codes_user ON codes(user_id, created_at);

CREATE TABLE IF NOT EXISTS scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  day TEXT NOT NULL,
  country TEXT, region TEXT, city TEXT,
  device TEXT, os TEXT, browser TEXT,
  referer TEXT,
  visitor TEXT
);
CREATE INDEX IF NOT EXISTS scans_code_ts ON scans(code_id, ts);

CREATE TABLE IF NOT EXISTS payments (
  session_id TEXT PRIMARY KEY,     -- Stripe Checkout session id
  user_id TEXT NOT NULL,
  pack TEXT NOT NULL,
  credits INTEGER NOT NULL,
  amount INTEGER NOT NULL,         -- cents
  currency TEXT NOT NULL,
  applied INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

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

-- Private visit counting (admin Traffic section)
CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, metric TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, metric, key));
CREATE TABLE IF NOT EXISTS visitors (day TEXT NOT NULL, vh TEXT NOT NULL, PRIMARY KEY (day, vh));

-- Wrong-PIN attempts per code and visitor per day
CREATE TABLE IF NOT EXISTS pin_attempts (code_id TEXT NOT NULL, vh TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (code_id, vh, day));
