-- 3. VZ Comic Dedicated Database (`DB_COMIC` -> `vz_comic_db`)
-- Host: comic.vz.gay · Format: WebP/AVIF, CBZ, PDF, .vzdraw, .vzdesign, .vzcomic

CREATE TABLE IF NOT EXISTS comic_series (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'VZ Comic Independen',
  year INTEGER NOT NULL,
  language TEXT NOT NULL DEFAULT 'id',
  accession_number TEXT NOT NULL UNIQUE,
  formats_json TEXT NOT NULL DEFAULT '["WebP/AVIF","CBZ","PDF"]',
  subjects_json TEXT NOT NULL DEFAULT '[]',
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  cover_r2_key TEXT,
  source_ecosystem TEXT NOT NULL DEFAULT 'direct',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS comic_panels (
  id TEXT PRIMARY KEY,
  comic_id TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  caption TEXT NOT NULL,
  scene_notes TEXT NOT NULL DEFAULT '',
  dialogue_json TEXT NOT NULL DEFAULT '[]',
  tone TEXT NOT NULL DEFAULT 'daylight',
  image_r2_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (comic_id) REFERENCES comic_series(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_comic_panels_page ON comic_panels (comic_id, page_number ASC);
