-- Selected demo plan and anonymous event counters. No payment or document records.
CREATE TABLE IF NOT EXISTS tc_demo_plans (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES tc_accounts(uid) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan IN ('starter','professional','business'))
);
CREATE TABLE IF NOT EXISTS tc_activity (
  day TEXT NOT NULL, event TEXT NOT NULL, total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day,event)
);

