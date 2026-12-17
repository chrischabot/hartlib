-- Hartlib catalogue. Records keep their searchable fields in columns and the rest in `data` (JSON).

CREATE TABLE lanes (
  name TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('reader', 'researcher', 'owner')),
  key_hash TEXT NOT NULL UNIQUE,
  capabilities TEXT NOT NULL DEFAULT '[]',
  wake_url TEXT,
  created TEXT NOT NULL,
  last_seen TEXT
);

CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO counters (name, value) VALUES ('S', 0), ('F', 0), ('B', 0), ('I', 0), ('R', 0), ('N', 0), ('U', 0), ('W', 0);

CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  norm TEXT NOT NULL,
  title TEXT NOT NULL,
  why TEXT,
  rating INTEGER,
  read_via TEXT NOT NULL,
  witness TEXT NOT NULL,
  specimen INTEGER NOT NULL DEFAULT 0,
  media TEXT NOT NULL DEFAULT 'text',
  status TEXT NOT NULL DEFAULT 'read',
  captured TEXT NOT NULL,
  lane TEXT NOT NULL,
  sha256 TEXT,
  previous TEXT,
  blob_key TEXT,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX sources_norm ON sources (norm);

-- A long page is kept in parts, because a value holds two megabytes.
CREATE TABLE source_text (id TEXT NOT NULL REFERENCES sources (id), part INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, PRIMARY KEY (id, part));

CREATE TABLE facts (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  label TEXT NOT NULL,
  attribution TEXT NOT NULL,
  status TEXT NOT NULL,
  lane TEXT NOT NULL,
  family TEXT NOT NULL,
  subject TEXT,
  key TEXT,
  value TEXT,
  evidence TEXT NOT NULL,
  review_by TEXT,
  date TEXT NOT NULL,
  batch TEXT,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX facts_status ON facts (status);
CREATE INDEX facts_subject_key ON facts (subject, key);
CREATE INDEX facts_lane ON facts (lane);

CREATE TABLE books (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  edition INTEGER NOT NULL,
  lane TEXT NOT NULL,
  family TEXT NOT NULL,
  date TEXT NOT NULL,
  inquiry TEXT,
  data TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE book_text (
  book_id TEXT NOT NULL REFERENCES books (id),
  edition INTEGER NOT NULL,
  text TEXT NOT NULL,
  lane TEXT NOT NULL,
  date TEXT NOT NULL,
  note TEXT,
  PRIMARY KEY (book_id, edition)
);

CREATE TABLE inquiries (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  statement TEXT NOT NULL,
  notebook TEXT NOT NULL DEFAULT '',
  sittings INTEGER NOT NULL DEFAULT 0,
  budget INTEGER NOT NULL DEFAULT 40,
  opened_by TEXT NOT NULL,
  opened TEXT NOT NULL
);

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  to_lane TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  from_lane TEXT NOT NULL,
  from_family TEXT NOT NULL,
  accepted_by TEXT,
  accepted_until TEXT,
  date TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX requests_status ON requests (status);

CREATE TABLE notes (id TEXT PRIMARY KEY, on_id TEXT, lane TEXT NOT NULL, date TEXT NOT NULL, text TEXT NOT NULL);

CREATE TABLE uploads (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  lane TEXT NOT NULL,
  created TEXT NOT NULL,
  blob_key TEXT,
  content_type TEXT,
  size INTEGER,
  pending TEXT NOT NULL
);

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  inquiry TEXT,
  every_hours INTEGER NOT NULL DEFAULT 24,
  status TEXT NOT NULL DEFAULT 'active',
  lane TEXT NOT NULL,
  created TEXT NOT NULL,
  last_run TEXT,
  last_sha TEXT,
  misses INTEGER NOT NULL DEFAULT 0
);

-- The Ephemerides: every change, append-only.
CREATE TABLE events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  lane TEXT NOT NULL,
  action TEXT NOT NULL,
  ref TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX events_ref ON events (ref);
CREATE INDEX events_at ON events (at);

-- Full-text search over facts, book chapters and source text. Trigram so that Chinese is searchable.
CREATE VIRTUAL TABLE search_idx USING fts5 (kind UNINDEXED, ref UNINDEXED, part UNINDEXED, title, body, tokenize = 'trigram');

-- A repeated write with the same key returns the first result and changes nothing.
CREATE TABLE idempotency (lane TEXT NOT NULL, key TEXT NOT NULL, result TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (lane, key));
