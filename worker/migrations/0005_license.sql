CREATE TABLE license_state (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  sealed_key TEXT,
  valid INTEGER,
  kind TEXT,
  expires_at TEXT,
  reason TEXT,
  checked_at TEXT,
  issued_at TEXT,
  first_attempt_at TEXT
);
