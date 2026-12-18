CREATE TABLE invoice_cache (
  scope TEXT NOT NULL,
  ksef_number TEXT NOT NULL,
  sealed TEXT NOT NULL,
  stored_at INTEGER NOT NULL,
  used_at INTEGER NOT NULL,
  PRIMARY KEY (scope, ksef_number)
);

CREATE INDEX invoice_cache_recent ON invoice_cache(scope, used_at DESC);
