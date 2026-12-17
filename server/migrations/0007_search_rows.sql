-- Where each entry of the full-text index is. The index itself can be asked for words and for a row, and for nothing
-- else: finding an entry by its record meant reading every entry, on every write. In a library of twenty thousand
-- entries that was a quarter of a second of the database's time, and files sent together overloaded it.
CREATE TABLE search_rows (row INTEGER PRIMARY KEY, ref TEXT NOT NULL, part TEXT NOT NULL, UNIQUE (ref, part));
INSERT OR IGNORE INTO search_rows (row, ref, part) SELECT rowid, ref, part FROM search_idx;
