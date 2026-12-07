-- 1. VZ Library Master Hub Database (`LIBRARY_DB` -> `vzlibrary-db`)
-- Greenfield Modular Architecture (1 Master + 4 Dedicated Sub-App D1 Shards)
-- Menyimpan indeks pencarian lintas format, audit publikasi VZ Desk/Builder, dan rak simpan pengguna.

CREATE TABLE IF NOT EXISTS library_registry (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('books', 'comic', 'manga', 'science')),
  shard_binding TEXT NOT NULL CHECK (shard_binding IN ('DB_BOOKS', 'DB_COMIC', 'DB_MANGA', 'DB_SCIENCE')),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'VZ Library',
  year INTEGER NOT NULL,
  language TEXT NOT NULL DEFAULT 'id',
  formats_json TEXT NOT NULL DEFAULT '[]',
  subjects_json TEXT NOT NULL DEFAULT '[]',
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  accession_number TEXT NOT NULL UNIQUE,
  isbn_or_doi TEXT,
  source_ecosystem TEXT NOT NULL DEFAULT 'direct',
  cover_r2_key TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_registry_category ON library_registry (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_registry_source ON library_registry (source_ecosystem);

CREATE TABLE IF NOT EXISTS library_submissions_audit (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  target_shard TEXT NOT NULL CHECK (target_shard IN ('DB_BOOKS', 'DB_COMIC', 'DB_MANGA', 'DB_SCIENCE')),
  source_ecosystem TEXT NOT NULL,
  package_extension TEXT,
  checksum_sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (item_id) REFERENCES library_registry(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS library_bookmarks (
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  reading_xp INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item_id)
);
