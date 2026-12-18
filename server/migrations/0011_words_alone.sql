-- The index that facts, chapters and media shared with the stored pages, made again without them. Deleting the pages'
-- entries would only mark them, and every search would go on reading past the marks. source_idx has had them since 0010.
-- In a library of thousands of records, create words_idx and fill it in slices first: this then brings it up to date.
CREATE VIRTUAL TABLE IF NOT EXISTS words_idx USING fts5 (kind UNINDEXED, ref UNINDEXED, part UNINDEXED, title, body, tokenize = 'trigram');
DELETE FROM words_idx WHERE rowid IN (
  SELECT n.rowid FROM words_idx n LEFT JOIN search_idx o ON o.rowid = n.rowid WHERE o.rowid IS NULL OR o.title IS NOT n.title OR o.body IS NOT n.body
);
INSERT INTO words_idx (rowid, kind, ref, part, title, body)
SELECT rowid, kind, ref, part, title, body FROM search_idx WHERE kind NOT IN ('source', 'specimen') AND rowid NOT IN (SELECT rowid FROM words_idx);
DROP TABLE search_idx;
ALTER TABLE words_idx RENAME TO search_idx;
