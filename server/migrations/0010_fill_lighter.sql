-- Fills what 0009 made room for. In a library of thousands of sources each of these is more than the database does at
-- once: run them in slices first (WHERE t.id BETWEEN ... for the second), and this migration finds nothing left to do.
UPDATE book_text SET size = length(text) WHERE size IS NULL;
INSERT OR IGNORE INTO search_rows (ref, part) SELECT t.id, 'text:' || t.part FROM source_text t JOIN sources s ON s.id = t.id WHERE s.status != 'purged';
INSERT INTO source_idx (rowid, title, body)
SELECT r.row, s.title, t.text FROM source_text t JOIN sources s ON s.id = t.id JOIN search_rows r ON r.ref = t.id AND r.part = 'text:' || t.part
WHERE s.status != 'purged' AND r.row NOT IN (SELECT rowid FROM source_idx);
