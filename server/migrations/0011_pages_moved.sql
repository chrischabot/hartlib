-- The entries of stored pages in the index they used to share. source_idx has had them since 0010, and nothing reads these.
-- In a library of thousands of sources, delete them some hundreds at a time first, and this finds none left.
DELETE FROM search_idx WHERE rowid IN (SELECT r.row FROM search_rows r JOIN source_idx i ON i.rowid = r.row WHERE r.ref >= 'S' AND r.ref < 'T');
