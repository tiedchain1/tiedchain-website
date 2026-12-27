PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS tc_accounts (
  uid TEXT PRIMARY KEY NOT NULL,
  email TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password TEXT,
  google_id TEXT UNIQUE,
  role TEXT CHECK(role IN ('merchant','student')),
  created INTEGER NOT NULL,
  CHECK ((password IS NOT NULL AND role IS NOT NULL AND google_id IS NULL) OR
         (google_id IS NOT NULL AND password IS NULL))
);
CREATE TABLE IF NOT EXISTS tc_sessions (
  id_hash TEXT PRIMARY KEY NOT NULL,
  uid TEXT NOT NULL REFERENCES tc_accounts(uid) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tc_session_user ON tc_sessions(uid);
CREATE INDEX IF NOT EXISTS tc_session_expiry ON tc_sessions(expires);
CREATE TABLE IF NOT EXISTS tc_challenges (
  id_hash TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, email TEXT NOT NULL,
  code_hash TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
  UNIQUE(kind,email)
);
CREATE INDEX IF NOT EXISTS tc_challenge_expiry ON tc_challenges(expires);
CREATE TABLE IF NOT EXISTS tc_limits (
  key_hash TEXT PRIMARY KEY NOT NULL, used INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tc_limits_expiry ON tc_limits(expires);
