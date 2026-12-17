-- A book is one volume on a topic. Two changes follow from that.
--
-- A correction, or a session's report, that was filed as a book of its own is folded into the book it belongs
-- to once its substance is revised in: folded_into names that book. A folded book stays in the catalogue, the
-- log and its editions, and can be unfolded, but no shelf, listing or search shows it.
--
-- A large topic is one book in several parts. A part is stored as a book of its own, so it keeps its editions
-- and reviews, and part_of names the book it belongs to, at position among its parts. Shelves and listings
-- show only the whole book.
ALTER TABLE books ADD COLUMN folded_into TEXT;
ALTER TABLE books ADD COLUMN part_of TEXT;
ALTER TABLE books ADD COLUMN position INTEGER;
CREATE INDEX books_folded ON books (folded_into);
CREATE INDEX books_part ON books (part_of, position);
