-- Media: the owner's own pictures, documents, slides, recordings and other files, kept beside the books they illustrate.
-- They are not sources. A source is evidence, copied from somewhere and cited by facts; a media item is material.
--
-- The bytes are in R2 under blob_key, with two smaller copies of a picture (.small and .large) made when first asked for.
-- An item is known by its content: the same bytes sent twice are one item.
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  described_by TEXT,
  kind TEXT NOT NULL,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  sha256 TEXT NOT NULL UNIQUE,
  blob_key TEXT NOT NULL,
  collection TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  -- Who added it, and with what scope: a reader is given the text only of documents the owner added.
  lane TEXT NOT NULL,
  scope TEXT NOT NULL,
  added TEXT NOT NULL
);
CREATE INDEX media_collection ON media (collection, id);

-- What a document says, in parts, as source_text is.
CREATE TABLE media_text (id TEXT NOT NULL REFERENCES media (id), part INTEGER NOT NULL DEFAULT 0, text TEXT NOT NULL, PRIMARY KEY (id, part));

-- An item shown under a chapter. Attaching makes no new edition: the chapter's words are unchanged. A picture placed among
-- the words is part of the chapter's text, written ![caption](M0001), and is not listed here.
CREATE TABLE attachments (
  book TEXT NOT NULL REFERENCES books (id),
  chapter TEXT NOT NULL,
  media TEXT NOT NULL REFERENCES media (id),
  position INTEGER NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  lane TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (book, chapter, media)
);
CREATE INDEX attachments_media ON attachments (media);

INSERT INTO counters (name, value) VALUES ('M', 0);
