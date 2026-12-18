CREATE TABLE preferences (
  slot INTEGER PRIMARY KEY CHECK (slot = 1),
  language TEXT NOT NULL DEFAULT 'auto' CHECK (language IN ('auto', 'en', 'pl', 'uk', 'ru')),
  client_language TEXT CHECK (client_language IN ('en', 'pl', 'uk', 'ru'))
);
