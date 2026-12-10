-- Run once on an existing database:
--   npx wrangler d1 execute scancarrot --remote --file migrations-0003-stats.sql
-- Private visit counting (admin Traffic section)
CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, metric TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, metric, key));
CREATE TABLE IF NOT EXISTS visitors (day TEXT NOT NULL, vh TEXT NOT NULL, PRIMARY KEY (day, vh));
