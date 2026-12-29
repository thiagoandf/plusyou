ALTER TABLE recipes ADD COLUMN created_by TEXT; -- a user id; NULL for recipes older than this column

CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role       TEXT NOT NULL,
  code_hash  TEXT UNIQUE, -- SHA-256 of the sign-in code; NULL when access was removed
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  at           TEXT NOT NULL,
  actor_id     TEXT NOT NULL,
  actor_name   TEXT NOT NULL,
  action       TEXT NOT NULL,
  subject_id   TEXT, -- a recipe slug or a user id
  subject_name TEXT,
  details      TEXT NOT NULL, -- JSON, see LogEvent in packages/core
  before       TEXT -- JSON: the recipe as it was before, and who had added it
);

CREATE INDEX IF NOT EXISTS events_by_subject ON events (subject_id, id);
CREATE INDEX IF NOT EXISTS events_by_actor ON events (actor_id, id);
