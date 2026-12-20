-- ScanCarrot: scheduling, end conditions, UTM, PIN codes, folders and tags, brand kit.
-- Additive only: no existing column or row is changed.
-- Run ONCE against production BEFORE deploying the Worker that uses it:
--   npx wrangler d1 execute scancarrot --remote --file migrations-0004-features.sql
-- (ALTER TABLE ADD COLUMN is not repeatable; if a line reports "duplicate column", that
--  column is already there and the rest of the file can be run without it.)

-- Per-code rules as one JSON document:
-- { tz, schedule:[{days:[0-6], from:"HH:MM", to:"HH:MM", url}], startsAt, endsAt,
--   maxScans, paused, ended:{message, url}, utm:{on, campaign} }
ALTER TABLE codes ADD COLUMN rules_json TEXT;
-- SHA-256 of "<code id>:<pin>". Never sent to the browser.
ALTER TABLE codes ADD COLUMN pin_hash TEXT;
ALTER TABLE codes ADD COLUMN folder TEXT;
-- Comma-separated, lower case.
ALTER TABLE codes ADD COLUMN tags TEXT;

-- Saved logo, colours and style, applied to new codes.
ALTER TABLE users ADD COLUMN brand_json TEXT;

-- Wrong-PIN attempts, per code and per visitor per day (salted hash, never the IP).
CREATE TABLE IF NOT EXISTS pin_attempts (
  code_id TEXT NOT NULL,
  vh TEXT NOT NULL,
  day TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (code_id, vh, day)
);
