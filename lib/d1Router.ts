import { resolveLibraryHost } from './hostRouter';
import type { CatalogCategory, LibrarySubApp } from './types';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<{ success?: boolean; results?: T[]; meta?: Record<string, unknown> }>;
  all<T = Record<string, unknown>>(): Promise<{ success?: boolean; results?: T[]; meta?: Record<string, unknown> }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch?<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
  exec?(query: string): Promise<unknown>;
}

export type SubAppShardRole = 'books' | 'comic' | 'manga' | 'science';
export type D1ShardRole = 'master' | SubAppShardRole;

export type D1BindingName =
  | 'LIBRARY_DB'
  | 'DB_BOOKS'
  | 'DB_COMIC'
  | 'DB_MANGA'
  | 'DB_SCIENCE';

export interface ModularD1BindingSpec {
  role: D1ShardRole;
  binding: D1BindingName;
  databaseName: string;
  schemaFile: string;
  hosts: readonly string[];
  location: 'apac';
  purpose: string;
}

/**
 * Greenfield 5-Database Modular Cloudflare D1 Topology (1 Master + 4 Sub-Apps).
 * Matches nabhan-rp/vzdesk & nabhan-rp/vzbuilder modular D1 convention from day 1
 * with zero legacy mono-DB migration overhead.
 */
export const MODULAR_D1_BINDING_SPECS: readonly ModularD1BindingSpec[] = [
  {
    role: 'master',
    binding: 'LIBRARY_DB',
    databaseName: 'vzlibrary-db',
    schemaFile: 'cloudflare/schema.sql',
    hosts: ['library.vz.gay'],
    location: 'apac',
    purpose: 'Master hub registry, global cross-format index, submissions audit, and user bookmarks',
  },
  {
    role: 'books',
    binding: 'DB_BOOKS',
    databaseName: 'vz_books_db',
    schemaFile: 'cloudflare/schema-books.sql',
    hosts: ['books.vz.gay'],
    location: 'apac',
    purpose: 'VZ Books catalog, EPUB/PDF/MD chapters, and book metadata',
  },
  {
    role: 'comic',
    binding: 'DB_COMIC',
    databaseName: 'vz_comic_db',
    schemaFile: 'cloudflare/schema-comic.sql',
    hosts: ['comic.vz.gay'],
    location: 'apac',
    purpose: 'VZ Comic series catalog, illustration panels, and CBZ/WebP archive pointers',
  },
  {
    role: 'manga',
    binding: 'DB_MANGA',
    databaseName: 'vz_manga_db',
    schemaFile: 'cloudflare/schema-manga.sql',
    hosts: ['manga.vz.gay'],
    location: 'apac',
    purpose: 'VZ Manga volumes, RTL reading metadata, and monochrome manga panels',
  },
  {
    role: 'science',
    binding: 'DB_SCIENCE',
    databaseName: 'vz_science_db',
    schemaFile: 'cloudflare/schema-science.sql',
    hosts: ['science.vz.gay', 'knowledge.vz.gay'],
    location: 'apac',
    purpose: 'VZ Science & Knowledge monographs, DOI index, CSV/XLSX datasets, and writing classes',
  },
] as const;

export interface LibraryD1Bindings {
  master: D1DatabaseLike | null;
  books: D1DatabaseLike | null;
  comic: D1DatabaseLike | null;
  manga: D1DatabaseLike | null;
  science: D1DatabaseLike | null;
}

export type LibraryD1Mode = 'modular_5_d1' | 'partial_d1' | 'local_memory';

export interface LibraryD1TopologySummary {
  mode: LibraryD1Mode;
  totalConfigured: number;
  totalDatabases: 5;
  shards: Record<
    D1ShardRole,
    {
      binding: D1BindingName;
      databaseName: string;
      configured: boolean;
    }
  >;
}

const ROLE_TO_BINDING: Record<D1ShardRole, D1BindingName> = {
  master: 'LIBRARY_DB',
  books: 'DB_BOOKS',
  comic: 'DB_COMIC',
  manga: 'DB_MANGA',
  science: 'DB_SCIENCE',
};

export function isD1DatabaseLike(value: unknown): value is D1DatabaseLike {
  if (!value || typeof value !== 'object') return false;
  return typeof (value as { prepare?: unknown }).prepare === 'function';
}

export function extractLibraryD1Bindings(
  env: Record<string, unknown> | null | undefined,
): LibraryD1Bindings {
  if (!env || typeof env !== 'object') {
    return {
      master: null,
      books: null,
      comic: null,
      manga: null,
      science: null,
    };
  }

  return {
    master: isD1DatabaseLike(env.LIBRARY_DB) ? env.LIBRARY_DB : null,
    books: isD1DatabaseLike(env.DB_BOOKS) ? env.DB_BOOKS : null,
    comic: isD1DatabaseLike(env.DB_COMIC) ? env.DB_COMIC : null,
    manga: isD1DatabaseLike(env.DB_MANGA) ? env.DB_MANGA : null,
    science: isD1DatabaseLike(env.DB_SCIENCE) ? env.DB_SCIENCE : null,
  };
}

export function resolveLibraryShardForCategory(category: CatalogCategory): SubAppShardRole {
  switch (category) {
    case 'books':
      return 'books';
    case 'comic':
      return 'comic';
    case 'manga':
      return 'manga';
    case 'science':
      return 'science';
  }
}

export function resolveLibraryShardForSubApp(subApp: LibrarySubApp): D1ShardRole {
  if (subApp === 'hub') return 'master';
  return resolveLibraryShardForCategory(subApp);
}

export function resolveLibraryShardForHost(rawHost: string | null | undefined): D1ShardRole {
  const brand = resolveLibraryHost(rawHost);
  return resolveLibraryShardForSubApp(brand.subApp);
}

export function getBindingNameForShard(role: D1ShardRole): D1BindingName {
  return ROLE_TO_BINDING[role];
}

/**
 * Strictly returns the dedicated D1 shard for the requested role.
 * Greenfield modular design: never falls back to a legacy mono-DB.
 */
export function getShardDatabase(
  bindings: LibraryD1Bindings,
  role: D1ShardRole,
): D1DatabaseLike | null {
  return bindings[role] ?? null;
}

export function getLibraryD1Topology(bindings: LibraryD1Bindings): LibraryD1TopologySummary {
  const shards = {
    master: {
      binding: 'LIBRARY_DB' as const,
      databaseName: 'vzlibrary-db',
      configured: Boolean(bindings.master),
    },
    books: {
      binding: 'DB_BOOKS' as const,
      databaseName: 'vz_books_db',
      configured: Boolean(bindings.books),
    },
    comic: {
      binding: 'DB_COMIC' as const,
      databaseName: 'vz_comic_db',
      configured: Boolean(bindings.comic),
    },
    manga: {
      binding: 'DB_MANGA' as const,
      databaseName: 'vz_manga_db',
      configured: Boolean(bindings.manga),
    },
    science: {
      binding: 'DB_SCIENCE' as const,
      databaseName: 'vz_science_db',
      configured: Boolean(bindings.science),
    },
  };

  const totalConfigured = Object.values(shards).filter((entry) => entry.configured).length;
  const mode: LibraryD1Mode =
    totalConfigured === 5
      ? 'modular_5_d1'
      : totalConfigured > 0
        ? 'partial_d1'
        : 'local_memory';

  return {
    mode,
    totalConfigured,
    totalDatabases: 5,
    shards,
  };
}

/**
 * Static, idempotent Auto-DDL statements mirroring `cloudflare/schema*.sql`.
 * Executed lazily once per Worker isolate per shard via `ensureShardSchema`.
 */
export const SHARD_DDL_STATEMENTS: Record<D1ShardRole, readonly string[]> = {
  master: [
    `CREATE TABLE IF NOT EXISTS library_registry (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_registry_category ON library_registry (category, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_registry_source ON library_registry (source_ecosystem)`,
    `CREATE TABLE IF NOT EXISTS library_submissions_audit (
      id TEXT PRIMARY KEY,
      item_id TEXT NOT NULL,
      target_shard TEXT NOT NULL CHECK (target_shard IN ('DB_BOOKS', 'DB_COMIC', 'DB_MANGA', 'DB_SCIENCE')),
      source_ecosystem TEXT NOT NULL,
      package_extension TEXT,
      checksum_sha256 TEXT,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES library_registry(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS library_bookmarks (
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      progress_pct INTEGER NOT NULL DEFAULT 0,
      reading_xp INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, item_id)
    )`,
  ],
  books: [
    `CREATE TABLE IF NOT EXISTS books_catalog (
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
    )`,
    `CREATE TABLE IF NOT EXISTS book_chapters (
      id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      chapter_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      read_minutes INTEGER NOT NULL DEFAULT 5,
      paragraphs_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books_catalog(id) ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_book_chapters_order ON book_chapters (book_id, chapter_number ASC)`,
  ],
  comic: [
    `CREATE TABLE IF NOT EXISTS comic_series (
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
    )`,
    `CREATE TABLE IF NOT EXISTS comic_panels (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_comic_panels_page ON comic_panels (comic_id, page_number ASC)`,
  ],
  manga: [
    `CREATE TABLE IF NOT EXISTS manga_volumes (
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
    )`,
    `CREATE TABLE IF NOT EXISTS manga_panels (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_manga_panels_page ON manga_panels (manga_id, page_number ASC)`,
  ],
  science: [
    `CREATE TABLE IF NOT EXISTS science_monographs (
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
    )`,
    `CREATE TABLE IF NOT EXISTS science_datasets (
      id TEXT PRIMARY KEY,
      monograph_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      license TEXT NOT NULL DEFAULT 'CC BY 4.0',
      columns_json TEXT NOT NULL DEFAULT '[]',
      rows_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (monograph_id) REFERENCES science_monographs(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS science_writing_classes (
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
    )`,
    `CREATE INDEX IF NOT EXISTS idx_science_datasets_monograph ON science_datasets (monograph_id)`,
    `CREATE INDEX IF NOT EXISTS idx_science_doi ON science_monographs (doi)`,
  ],
};

const initializedShards = new WeakMap<D1DatabaseLike, Set<D1ShardRole>>();

/**
 * Ensures tables & indexes exist for the given D1 shard at most once per Worker isolate.
 * Returns `true` when DDL ran on this call, or `false` when already cached for this isolate.
 */
export async function ensureShardSchema(
  db: D1DatabaseLike,
  role: D1ShardRole,
): Promise<boolean> {
  let completed = initializedShards.get(db);
  if (completed?.has(role)) {
    return false;
  }

  const statements = SHARD_DDL_STATEMENTS[role];
  if (typeof db.batch === 'function') {
    await db.batch(statements.map((sql) => db.prepare(sql)));
  } else {
    for (const sql of statements) {
      await db.prepare(sql).run();
    }
  }

  if (!completed) {
    completed = new Set<D1ShardRole>();
    initializedShards.set(db, completed);
  }
  completed.add(role);
  return true;
}
