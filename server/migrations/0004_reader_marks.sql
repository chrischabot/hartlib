-- The reading room remembers, per signed-in reader, the edition at which each chapter was last read.
-- A row with chapter '' is the baseline taken at the reader's first visit: everything filed before it counts as read.
-- This is the reader's own state, not a library record, so it is not in the event log.
CREATE TABLE marks (
  reader TEXT NOT NULL,
  book TEXT NOT NULL,
  chapter TEXT NOT NULL,
  edition INTEGER NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (reader, book, chapter)
);
