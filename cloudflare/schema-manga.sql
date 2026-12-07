-- 4. VZ Manga Dedicated Database (`DB_MANGA` -> `vz_manga_db`)
-- Host: manga.vz.gay · Reading Mode: Authentic Right-to-Left (RTL) & Vertical Strip

CREATE TABLE IF NOT EXISTS manga_volumes (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'VZ Manga Independent Press',
  year INTEGER NOT NULL,
  language TEXT NOT NULL DEFAULT 'ja/id',
  accession_number TEXT NOT NULL UNIQUE,
  reading_direction TEXT NOT NULL DEFAULT 'rtl' CHECK (reading_direction IN ('rtl', 'ltr')),
  formats_json TEXT NOT NULL DEFAULT '["RTL Pages","Vertical Strip","CBZ","WebP"]',
  subjects_json TEXT NOT NULL DEFAULT '[]',
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  cover_r2_key TEXT,
  source_ecosystem TEXT NOT NULL DEFAULT 'direct',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS manga_panels (
  id TEXT PRIMARY KEY,
  manga_id TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  caption TEXT NOT NULL,
  scene_notes TEXT NOT NULL DEFAULT '',
  dialogue_json TEXT NOT NULL DEFAULT '[]',
  tone TEXT NOT NULL DEFAULT 'ink',
  image_r2_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (manga_id) REFERENCES manga_volumes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_manga_panels_page ON manga_panels (manga_id, page_number ASC);
