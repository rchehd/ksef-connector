CREATE TABLE payment_marks (
  scope TEXT NOT NULL,
  ksef_number TEXT NOT NULL,
  paid_on TEXT NOT NULL,
  sealed_note TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (scope, ksef_number)
);
