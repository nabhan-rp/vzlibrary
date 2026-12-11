import {
  type D1DatabaseLike,
  extractLibraryD1Bindings,
  type LibraryD1Bindings,
} from './d1Router';
import { readRuntimeEnvVar, type VzLibraryCloudflareEnv } from './cloudflareEnv';
import { buildDualIdentityCandidates, constantTimeEqual } from './vzAuth';

export type UserSummaryServiceId =
  | 'library'
  | 'books'
  | 'comic'
  | 'manga'
  | 'science-knowledge';

export interface UserSummaryHighlight {
  labelId: string;
  labelEn: string;
  value: string;
}

export interface UserSummaryResponsePayload {
  ok: true;
  serviceId: UserSummaryServiceId;
  hasActivity: boolean;
  summaryId: string;
  summaryEn: string;
  highlights: UserSummaryHighlight[];
  lastActivityAt: string | null;
}

const VALID_SERVICE_IDS = new Set<UserSummaryServiceId>([
  'library',
  'books',
  'comic',
  'manga',
  'science-knowledge',
]);

const MUTATION_OR_DDL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|PRAGMA|VACUUM|REINDEX)\b/i;

/**
 * Strictly guards all internal summary queries to guarantee ZERO database writes
 * and mandatory parameterized `WHERE` scoping.
 */
export function assertReadOnlyUserSelectSql(sql: string): { safe: boolean; reason?: string } {
  const trimmed = sql.trim();
  if (!trimmed) {
    return { safe: false, reason: 'EMPTY_SQL' };
  }
  if (trimmed.includes(';')) {
    return { safe: false, reason: 'MULTI_STATEMENT_FORBIDDEN' };
  }
  if (!/^SELECT\b/i.test(trimmed)) {
    return { safe: false, reason: 'NON_SELECT_FORBIDDEN' };
  }
  if (MUTATION_OR_DDL_PATTERN.test(trimmed)) {
    return { safe: false, reason: 'MUTATION_KEYWORD_FORBIDDEN' };
  }
  if (!/\bWHERE\b/i.test(trimmed)) {
    return { safe: false, reason: 'MISSING_WHERE_SCOPE' };
  }
  if (!trimmed.includes('?')) {
    return { safe: false, reason: 'MISSING_PARAMETER_BINDING' };
  }
  return { safe: true };
}

export function normalizeSummaryServiceId(
  rawServiceId: string | null | undefined,
  rawDomain?: string | null | undefined,
): UserSummaryServiceId {
  const candidate = (rawServiceId || '').trim().toLowerCase();
  if (VALID_SERVICE_IDS.has(candidate as UserSummaryServiceId)) {
    return candidate as UserSummaryServiceId;
  }
  if (candidate === 'science' || candidate === 'knowledge') {
    return 'science-knowledge';
  }

  const domain = (rawDomain || '').trim().toLowerCase();
  if (domain.startsWith('books.')) return 'books';
  if (domain.startsWith('comic.') || domain.startsWith('comics.')) return 'comic';
  if (domain.startsWith('manga.')) return 'manga';
  if (domain.startsWith('science.') || domain.startsWith('knowledge.')) {
    return 'science-knowledge';
  }
  return 'library';
}

export function normalizeIsoTimestamp(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Convert SQLite `YYYY-MM-DD HH:MM:SS` into canonical ISO-8601 UTC
  const candidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function buildInClausePlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

async function runReadOnlyQueryAll<T>(
  db: D1DatabaseLike,
  sql: string,
  params: unknown[],
): Promise<T[]> {
  const guard = assertReadOnlyUserSelectSql(sql);
  if (!guard.safe) {
    throw new Error(`READ_ONLY_GUARD_BLOCKED:${guard.reason}`);
  }
  const result = await db.prepare(sql).bind(...params).all<T>();
  return Array.isArray(result.results) ? result.results : [];
}

async function runReadOnlyQueryFirst<T>(
  db: D1DatabaseLike,
  sql: string,
  params: unknown[],
): Promise<T | null> {
  const guard = assertReadOnlyUserSelectSql(sql);
  if (!guard.safe) {
    throw new Error(`READ_ONLY_GUARD_BLOCKED:${guard.reason}`);
  }
  return db.prepare(sql).bind(...params).first<T>();
}

interface BookmarkRow {
  item_id: string;
  progress_pct: number;
  reading_xp: number;
  updated_at: string | null;
  category?: string | null;
}

const PREFIX_CATEGORY_MAP: ReadonlyArray<readonly [string, 'books' | 'comic' | 'manga' | 'science']> = [
  ['bk-', 'books'],
  ['book-', 'books'],
  ['cm-', 'comic'],
  ['comic-', 'comic'],
  ['mg-', 'manga'],
  ['manga-', 'manga'],
  ['sc-', 'science'],
  ['science-', 'science'],
];

function inferCategoryFromItemId(itemId: string): 'books' | 'comic' | 'manga' | 'science' | null {
  const lower = itemId.toLowerCase();
  for (const [prefix, category] of PREFIX_CATEGORY_MAP) {
    if (lower.startsWith(prefix)) return category;
  }
  return null;
}

const SERVICE_TO_CATEGORY: Record<
  Exclude<UserSummaryServiceId, 'library'>,
  {
    category: 'books' | 'comic' | 'manga' | 'science';
    shardKey: 'books' | 'comic' | 'manga' | 'science';
    catalogTable: 'books_catalog' | 'comic_series' | 'manga_volumes' | 'science_monographs';
    nounId: string;
    nounEnSingular: string;
    nounEnPlural: string;
    emptyId: string;
    emptyEn: string;
    savedLabelId: string;
    savedLabelEn: string;
  }
> = {
  books: {
    category: 'books',
    shardKey: 'books',
    catalogTable: 'books_catalog',
    nounId: 'buku',
    nounEnSingular: 'book',
    nounEnPlural: 'books',
    emptyId: 'Belum ada buku tersimpan di rak pribadi',
    emptyEn: 'No books saved on your shelf yet',
    savedLabelId: 'Buku tersimpan',
    savedLabelEn: 'Saved books',
  },
  comic: {
    category: 'comic',
    shardKey: 'comic',
    catalogTable: 'comic_series',
    nounId: 'komik',
    nounEnSingular: 'comic',
    nounEnPlural: 'comics',
    emptyId: 'Belum ada komik tersimpan di rak pribadi',
    emptyEn: 'No comics saved on your shelf yet',
    savedLabelId: 'Komik tersimpan',
    savedLabelEn: 'Saved comics',
  },
  manga: {
    category: 'manga',
    shardKey: 'manga',
    catalogTable: 'manga_volumes',
    nounId: 'manga',
    nounEnSingular: 'manga volume',
    nounEnPlural: 'manga volumes',
    emptyId: 'Belum ada manga tersimpan di rak pribadi',
    emptyEn: 'No manga volumes saved on your shelf yet',
    savedLabelId: 'Manga tersimpan',
    savedLabelEn: 'Saved manga',
  },
  'science-knowledge': {
    category: 'science',
    shardKey: 'science',
    catalogTable: 'science_monographs',
    nounId: 'artikel sains',
    nounEnSingular: 'science article',
    nounEnPlural: 'science articles',
    emptyId: 'Belum ada artikel sains tersimpan di rak pribadi',
    emptyEn: 'No science articles saved on your shelf yet',
    savedLabelId: 'Artikel sains tersimpan',
    savedLabelEn: 'Saved science articles',
  },
};

/**
 * Fetches a user's bookmarked rows from `LIBRARY_DB` using dual-identity lookup
 * (`vzSub`, `legacyAuth0Sub`, `primaryEmail`, `vzMail`).
 */
export async function queryDualIdentityBookmarks(
  masterDb: D1DatabaseLike,
  identityCandidates: string[],
): Promise<BookmarkRow[]> {
  if (identityCandidates.length === 0) return [];
  const placeholders = buildInClausePlaceholders(identityCandidates.length);
  const lowerCandidates = identityCandidates.map((v) => v.toLowerCase());

  const sql = `SELECT b.item_id, b.progress_pct, b.reading_xp, b.updated_at, r.category
FROM library_bookmarks b
LEFT JOIN library_registry r ON r.id = b.item_id
WHERE b.user_id IN (${placeholders}) OR LOWER(b.user_id) IN (${placeholders})
ORDER BY b.updated_at DESC
LIMIT 500`;

  try {
    return await runReadOnlyQueryAll<BookmarkRow>(masterDb, sql, [
      ...identityCandidates,
      ...lowerCandidates,
    ]);
  } catch {
    // Fallback if library_registry hasn't been initialized yet on a fresh DB
    const fallbackSql = `SELECT item_id, progress_pct, reading_xp, updated_at
FROM library_bookmarks
WHERE user_id IN (${placeholders}) OR LOWER(user_id) IN (${placeholders})
ORDER BY updated_at DESC
LIMIT 500`;
    try {
      return await runReadOnlyQueryAll<BookmarkRow>(masterDb, fallbackSql, [
        ...identityCandidates,
        ...lowerCandidates,
      ]);
    } catch {
      return [];
    }
  }
}

async function resolveShardMatchedItemIds(
  shardDb: D1DatabaseLike | null,
  catalogTable: 'books_catalog' | 'comic_series' | 'manga_volumes' | 'science_monographs',
  itemIds: string[],
): Promise<Set<string>> {
  const matched = new Set<string>();
  if (!shardDb || itemIds.length === 0) return matched;

  const bounded = itemIds.slice(0, 100);
  const placeholders = buildInClausePlaceholders(bounded.length);
  const sql = `SELECT id FROM ${catalogTable} WHERE id IN (${placeholders})`;

  try {
    const rows = await runReadOnlyQueryAll<{ id: string }>(shardDb, sql, bounded);
    for (const row of rows) {
      if (row && typeof row.id === 'string') {
        matched.add(row.id);
      }
    }
  } catch {
    // Table may not exist yet on an empty shard
  }

  return matched;
}

async function countUserAuthoredInShard(
  shardDb: D1DatabaseLike | null,
  catalogTable: 'books_catalog' | 'comic_series' | 'manga_volumes' | 'science_monographs',
  identityCandidates: string[],
): Promise<{ count: number; lastUpdatedAt: string | null }> {
  if (!shardDb || identityCandidates.length === 0) {
    return { count: 0, lastUpdatedAt: null };
  }
  const lowerCandidates = identityCandidates.map((v) => v.toLowerCase());
  const placeholders = buildInClausePlaceholders(lowerCandidates.length);
  const sql = `SELECT COUNT(*) AS total, MAX(updated_at) AS last_updated_at FROM ${catalogTable} WHERE LOWER(author) IN (${placeholders})`;
  try {
    const row = await runReadOnlyQueryFirst<{
      total: number | null;
      last_updated_at: string | null;
    }>(shardDb, sql, lowerCandidates);
    return {
      count: Number(row?.total || 0),
      lastUpdatedAt: normalizeIsoTimestamp(row?.last_updated_at),
    };
  } catch {
    return { count: 0, lastUpdatedAt: null };
  }
}

function pickLatestIsoTimestamp(values: Array<string | null | undefined>): string | null {
  let latestMs = -1;
  let latestIso: string | null = null;
  for (const val of values) {
    const iso = normalizeIsoTimestamp(val);
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = iso;
    }
  }
  return latestIso;
}

/**
 * Builds the strictly read-only summary payload for `myaccount.vz.gay`
 * across all 5 VZ Library service cards (`library`, `books`, `comic`, `manga`, `science-knowledge`).
 */
export async function buildReadOnlyUserSummary(options: {
  serviceId: UserSummaryServiceId;
  bindings: LibraryD1Bindings;
  identityCandidates: string[];
}): Promise<UserSummaryResponsePayload> {
  const { serviceId, bindings, identityCandidates } = options;

  const allBookmarks = bindings.master
    ? await queryDualIdentityBookmarks(bindings.master, identityCandidates)
    : [];

  // Deduplicate by item_id across dual identities (keep highest progress/XP & newest timestamp)
  const dedupedByItem = new Map<string, BookmarkRow>();
  for (const row of allBookmarks) {
    const existing = dedupedByItem.get(row.item_id);
    if (!existing) {
      dedupedByItem.set(row.item_id, row);
    } else {
      const mergedUpdated = pickLatestIsoTimestamp([existing.updated_at, row.updated_at]);
      dedupedByItem.set(row.item_id, {
        item_id: row.item_id,
        progress_pct: Math.max(Number(existing.progress_pct || 0), Number(row.progress_pct || 0)),
        reading_xp: Math.max(Number(existing.reading_xp || 0), Number(row.reading_xp || 0)),
        updated_at: mergedUpdated,
        category: existing.category || row.category || null,
      });
    }
  }

  const uniqueBookmarks = Array.from(dedupedByItem.values());

  if (serviceId === 'library') {
    const savedCount = uniqueBookmarks.length;
    const totalXp = uniqueBookmarks.reduce((sum, row) => sum + Number(row.reading_xp || 0), 0);
    const completedCount = uniqueBookmarks.filter((row) => Number(row.progress_pct || 0) >= 100).length;
    const lastActivityAt = pickLatestIsoTimestamp(uniqueBookmarks.map((r) => r.updated_at));
    const hasActivity = savedCount > 0;

    return {
      ok: true,
      serviceId: 'library',
      hasActivity,
      summaryId: hasActivity
        ? `${savedCount} koleksi tersimpan di rak pribadi VZ Library`
        : 'Belum ada koleksi tersimpan di rak pribadi VZ Library',
      summaryEn: hasActivity
        ? `${savedCount} ${savedCount === 1 ? 'item' : 'items'} saved on your VZ Library shelf`
        : 'No items saved on your VZ Library shelf yet',
      highlights: [
        {
          labelId: 'Koleksi tersimpan',
          labelEn: 'Saved items',
          value: String(savedCount),
        },
        ...(completedCount > 0
          ? [
              {
                labelId: 'Selesai dibaca',
                labelEn: 'Completed reads',
                value: String(completedCount),
              },
            ]
          : []),
        ...(totalXp > 0
          ? [
              {
                labelId: 'Poin baca',
                labelEn: 'Reading XP',
                value: String(totalXp),
              },
            ]
          : []),
      ],
      lastActivityAt,
    };
  }

  const spec = SERVICE_TO_CATEGORY[serviceId];
  const shardDb = bindings[spec.shardKey];
  const allItemIds = uniqueBookmarks.map((row) => row.item_id);
  const shardMatchedIds = await resolveShardMatchedItemIds(
    shardDb,
    spec.catalogTable,
    allItemIds,
  );

  const scopedBookmarks = uniqueBookmarks.filter((row) => {
    if (row.category === spec.category) return true;
    if (shardMatchedIds.has(row.item_id)) return true;
    if (!row.category && inferCategoryFromItemId(row.item_id) === spec.category) return true;
    return false;
  });

  const authored = await countUserAuthoredInShard(shardDb, spec.catalogTable, identityCandidates);
  const savedCount = scopedBookmarks.length;
  const totalXp = scopedBookmarks.reduce((sum, row) => sum + Number(row.reading_xp || 0), 0);
  const lastActivityAt = pickLatestIsoTimestamp([
    ...scopedBookmarks.map((r) => r.updated_at),
    authored.lastUpdatedAt,
  ]);
  const hasActivity = savedCount > 0 || authored.count > 0;

  const summaryId =
    savedCount > 0
      ? `${savedCount} ${spec.nounId} tersimpan di rak pribadi`
      : authored.count > 0
        ? `${authored.count} ${spec.nounId} diterbitkan oleh Anda`
        : spec.emptyId;

  const summaryEn =
    savedCount > 0
      ? `${savedCount} ${savedCount === 1 ? spec.nounEnSingular : spec.nounEnPlural} saved on your shelf`
      : authored.count > 0
        ? `${authored.count} ${authored.count === 1 ? spec.nounEnSingular : spec.nounEnPlural} published by you`
        : spec.emptyEn;

  const highlights: UserSummaryHighlight[] = [
    {
      labelId: spec.savedLabelId,
      labelEn: spec.savedLabelEn,
      value: String(savedCount),
    },
  ];

  if (authored.count > 0) {
    highlights.push({
      labelId: 'Karya diterbitkan',
      labelEn: 'Published works',
      value: String(authored.count),
    });
  } else if (totalXp > 0) {
    highlights.push({
      labelId: 'Poin baca',
      labelEn: 'Reading XP',
      value: String(totalXp),
    });
  }

  return {
    ok: true,
    serviceId,
    hasActivity,
    summaryId,
    summaryEn,
    highlights,
    lastActivityAt,
  };
}

/**
 * Shared request handler for `GET /internal/v1/user-summary` used by BOTH:
 * - `app/internal/v1/user-summary/route.ts` (Next.js App Router)
 * - `cloudflare/worker-library.ts` (direct Worker-to-Worker Service Binding fast path)
 */
export async function handleInternalUserSummaryRequest(
  request: Request,
  env: Partial<VzLibraryCloudflareEnv>,
): Promise<Response> {
  if (request.method !== 'GET') {
    return Response.json(
      { ok: false, error: 'METHOD_NOT_ALLOWED' },
      { status: 405, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const expectedSecret = readRuntimeEnvVar('INTERNAL_RPC_SECRET', env);
  if (!expectedSecret) {
    return Response.json(
      { ok: false, error: 'INTERNAL_RPC_NOT_CONFIGURED' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const providedSecret = (request.headers.get('x-vz-internal-secret') || '').trim();
  if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return Response.json(
      { ok: false, error: 'UNAUTHORIZED_INTERNAL_RPC' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const url = new URL(request.url);
  const serviceId = normalizeSummaryServiceId(
    url.searchParams.get('serviceId'),
    url.searchParams.get('domain'),
  );

  const identityCandidates = buildDualIdentityCandidates({
    vzSub: request.headers.get('x-vz-user-sub'),
    legacyAuth0Sub: request.headers.get('x-vz-legacy-sub'),
    primaryEmail: request.headers.get('x-vz-user-email'),
    vzMail:
      request.headers.get('x-vz-user-vzmail') ||
      request.headers.get('x-vz-mail'),
  });

  if (identityCandidates.length === 0) {
    return Response.json(
      { ok: false, error: 'MISSING_USER_IDENTITY' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const bindings = extractLibraryD1Bindings(env as Record<string, unknown>);
  const summary = await buildReadOnlyUserSummary({
    serviceId,
    bindings,
    identityCandidates,
  });

  return Response.json(summary, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
