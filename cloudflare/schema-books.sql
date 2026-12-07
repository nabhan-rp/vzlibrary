-- 2. VZ Books Dedicated Database (`DB_BOOKS` -> `vz_books_db`)
-- Host: books.vz.gay · Format: EPUB, PDF, Markdown, .vzdoc, .vzpress, .vzdiary

CREATE TABLE IF NOT EXISTS books_catalog (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'Pustaka VZ Books',
  year INTEGER NOT NULL,
  language TEXT NOT NULL DEFAULT 'id',
  isbn TEXT,
  accession_number TEXT NOT NULL UNIQUE,
  formats_json TEXT NOT NULL DEFAULT '["EPUB","PDF","MD"]',
  subjects_json TEXT NOT NULL DEFAULT '[]',
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  cover_r2_key TEXT,
  source_ecosystem TEXT NOT NULL DEFAULT 'direct',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS book_chapters (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  read_minutes INTEGER NOT NULL DEFAULT 5,
  paragraphs_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (book_id) REFERENCES books_catalog(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_book_chapters_order ON book_chapters (book_id, chapter_number ASC);
