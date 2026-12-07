-- 5. VZ Science & Knowledge Dedicated Database (`DB_SCIENCE` -> `vz_science_db`)
-- Hosts: science.vz.gay & knowledge.vz.gay · Format: PDF, CSV/XLSX, BibTeX, RIS, DOI, .vzcite, .vzsheet, .vzekon

CREATE TABLE IF NOT EXISTS science_monographs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL,
  publisher TEXT NOT NULL DEFAULT 'VZ Science Open Press',
  year INTEGER NOT NULL,
  language TEXT NOT NULL DEFAULT 'id/en',
  doi TEXT,
  accession_number TEXT NOT NULL UNIQUE,
  formats_json TEXT NOT NULL DEFAULT '["PDF","CSV","BibTeX","RIS"]',
  subjects_json TEXT NOT NULL DEFAULT '[]',
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  chapters_json TEXT NOT NULL DEFAULT '[]',
  cover_r2_key TEXT,
  source_ecosystem TEXT NOT NULL DEFAULT 'direct',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS science_datasets (
  id TEXT PRIMARY KEY,
  monograph_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  license TEXT NOT NULL DEFAULT 'CC BY 4.0',
  columns_json TEXT NOT NULL DEFAULT '[]',
  rows_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (monograph_id) REFERENCES science_monographs(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS science_writing_classes (
  id TEXT PRIMARY KEY,
  display_order INTEGER NOT NULL DEFAULT 1,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL,
  duration TEXT NOT NULL,
  level_id TEXT NOT NULL,
  level_en TEXT NOT NULL,
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  deliverable_id TEXT NOT NULL,
  deliverable_en TEXT NOT NULL,
  vzdesk_template TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_science_datasets_monograph ON science_datasets (monograph_id);
CREATE INDEX IF NOT EXISTS idx_science_doi ON science_monographs (doi);
