-- Questions that read a whole table to find a few rows, each given an index that holds only those rows. A query must
-- repeat an index's condition word for word, or SQLite does not use it.
CREATE INDEX facts_counter ON facts (id) WHERE json_type(data, '$.counter') = 'array';
CREATE INDEX facts_batch ON facts (batch, id) WHERE batch IS NOT NULL;
CREATE INDEX events_lane ON events (lane, seq);
CREATE INDEX events_books ON events (seq) WHERE action IN ('book', 'revise', 'fold', 'unfold', 'attach', 'detach', 'withdraw');

-- An edition was a whole copy of its book, so a book of fifty chapters was written again for each one revised. The
-- current edition is still kept whole. An earlier one names its chapters in order (pieces), and each is kept once.
ALTER TABLE book_text ADD COLUMN size INTEGER;
ALTER TABLE book_text ADD COLUMN pieces TEXT;
CREATE TABLE book_pieces (book_id TEXT NOT NULL, sha TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY (book_id, sha));
-- A book's history, without its texts, and the editions still to be put away.
CREATE INDEX book_editions ON book_text (book_id, edition, lane, date, note, size);
CREATE INDEX book_whole ON book_text (book_id, edition) WHERE pieces IS NULL;

-- The words of sources, in an index of their own. In one table with facts and chapters, every search for a fact read
-- through the matches of all the stored pages first. This one keeps no copy of the text, which source_text has.
-- Its rows are those of search_rows.
CREATE VIRTUAL TABLE source_idx USING fts5 (title, body, tokenize = 'trigram', content = '', contentless_delete = 1);

-- What the owner's check found sound, so that it looks again only at what has changed: a fact, and a seal of its evidence.
CREATE TABLE proven (fact TEXT PRIMARY KEY, seal TEXT NOT NULL);
