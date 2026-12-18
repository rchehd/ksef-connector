CREATE TABLE connection (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  version TEXT NOT NULL,
  environment TEXT NOT NULL,
  nip TEXT NOT NULL,
  method TEXT NOT NULL,
  encrypted TEXT NOT NULL,
  certificate_expiry TEXT,
  checked_at TEXT NOT NULL
);

CREATE TABLE notification_contexts (
  scope TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  enabled_at TEXT,
  checkpoint TEXT,
  checked_at INTEGER,
  sync_id TEXT,
  last_error TEXT
);

CREATE TABLE deliveries (
  scope TEXT NOT NULL REFERENCES notification_contexts(scope),
  ksef_number TEXT NOT NULL,
  received_at TEXT NOT NULL,
  delivery_id TEXT,
  leased_until INTEGER,
  notified_at INTEGER,
  PRIMARY KEY (scope, ksef_number)
);

CREATE INDEX deliveries_waiting ON deliveries(scope, notified_at, leased_until, received_at);
CREATE INDEX deliveries_history ON deliveries(scope, notified_at DESC, ksef_number DESC);
