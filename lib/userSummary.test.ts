import test from 'node:test';
import assert from 'node:assert/strict';
import type { D1DatabaseLike, D1PreparedStatementLike } from './d1Router';
import {
  assertReadOnlyUserSelectSql,
  buildReadOnlyUserSummary,
  handleInternalUserSummaryRequest,
  normalizeSummaryServiceId,
} from './userSummary';

interface MockBookmarkRecord {
  user_id: string;
  item_id: string;
  progress_pct: number;
  reading_xp: number;
  updated_at: string;
  category?: string;
}

interface MockShardRecord {
  id: string;
  author: string;
  updated_at: string;
}

function createMockReadOnlyD1(options: {
  bookmarks?: MockBookmarkRecord[];
  shardRows?: MockShardRecord[];
  shardTable?: string;
}): { db: D1DatabaseLike; executedSql: string[] } {
  const executedSql: string[] = [];

  const db: D1DatabaseLike = {
    prepare(sql: string): D1PreparedStatementLike {
      executedSql.push(sql);
      let bound: unknown[] = [];

      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async all<T = Record<string, unknown>>() {
          const normalized = sql.replace(/\s+/g, ' ').trim();

          if (normalized.includes('FROM library_bookmarks')) {
            const set = new Set(bound.map((v) => String(v)));
            const lowerSet = new Set(bound.map((v) => String(v).toLowerCase()));
            const matched = (options.bookmarks || []).filter(
              (row) => set.has(row.user_id) || lowerSet.has(row.user_id.toLowerCase()),
            );
            return { results: matched as unknown as T[] };
          }

          if (options.shardTable && normalized.includes(`SELECT id FROM ${options.shardTable}`)) {
            const idSet = new Set(bound.map((v) => String(v)));
            const matched = (options.shardRows || [])
              .filter((r) => idSet.has(r.id))
              .map((r) => ({ id: r.id }));
            return { results: matched as unknown as T[] };
          }

          return { results: [] };
        },
        async first<T = Record<string, unknown>>() {
          const normalized = sql.replace(/\s+/g, ' ').trim();
          if (options.shardTable && normalized.includes(`FROM ${options.shardTable}`) && normalized.includes('COUNT(*)')) {
            const authorSet = new Set(bound.map((v) => String(v).toLowerCase()));
            const matched = (options.shardRows || []).filter((r) =>
              authorSet.has(r.author.toLowerCase()),
            );
            const latest = matched.map((r) => r.updated_at).sort().at(-1) ?? null;
            return {
              total: matched.length,
              last_updated_at: latest,
            } as unknown as T;
          }
          return null;
        },
        async run() {
          throw new Error('MUTATION_NOT_ALLOWED_IN_READ_ONLY_TEST');
        },
      };

      return stmt;
    },
    async exec() {
      throw new Error('EXEC_DDL_NOT_ALLOWED_IN_READ_ONLY_TEST');
    },
  };

  return { db, executedSql };
}

test('assertReadOnlyUserSelectSql enforces strictly parameterized SELECT with WHERE and blocks all mutations/DDL', () => {
  assert.equal(
    assertReadOnlyUserSelectSql('SELECT item_id FROM library_bookmarks WHERE user_id IN (?, ?)').safe,
    true,
  );
  assert.equal(assertReadOnlyUserSelectSql('DELETE FROM library_bookmarks WHERE user_id = ?').safe, false);
  assert.equal(assertReadOnlyUserSelectSql('UPDATE library_bookmarks SET progress_pct = 50 WHERE user_id = ?').safe, false);
  assert.equal(assertReadOnlyUserSelectSql('INSERT INTO library_bookmarks VALUES (?)').safe, false);
  assert.equal(assertReadOnlyUserSelectSql('DROP TABLE library_bookmarks').safe, false);
  assert.equal(assertReadOnlyUserSelectSql('SELECT * FROM library_bookmarks').safe, false);
  assert.equal(assertReadOnlyUserSelectSql("SELECT * FROM library_bookmarks WHERE user_id = 'abc'").safe, false);
  assert.equal(
    assertReadOnlyUserSelectSql('SELECT item_id FROM library_bookmarks WHERE user_id = ?; DROP TABLE x').safe,
    false,
  );
});

test('normalizeSummaryServiceId maps query params and domains accurately', () => {
  assert.equal(normalizeSummaryServiceId('books'), 'books');
  assert.equal(normalizeSummaryServiceId('comic'), 'comic');
  assert.equal(normalizeSummaryServiceId('manga'), 'manga');
  assert.equal(normalizeSummaryServiceId('science-knowledge'), 'science-knowledge');
  assert.equal(normalizeSummaryServiceId('science'), 'science-knowledge');
  assert.equal(normalizeSummaryServiceId('', 'knowledge.vz.gay'), 'science-knowledge');
  assert.equal(normalizeSummaryServiceId('', 'books.vz.gay'), 'books');
  assert.equal(normalizeSummaryServiceId('unknown', 'library.vz.gay'), 'library');
});

test('buildReadOnlyUserSummary aggregates dual-identity bookmarks across all 5 serviceIds without DB writes', async () => {
  const master = createMockReadOnlyD1({
    bookmarks: [
      {
        user_id: 'vz_sub_01',
        item_id: 'bk-atlas-maritim',
        progress_pct: 100,
        reading_xp: 240,
        updated_at: '2026-12-08 09:30:00',
        category: 'books',
      },
      {
        // Legacy Auth0 user_id for the same person
        user_id: 'auth0|legacy-01',
        item_id: 'cm-langit-jakarta',
        progress_pct: 60,
        reading_xp: 120,
        updated_at: '2026-12-09 08:15:00',
        category: 'comic',
      },
      {
        // Primary email fallback
        user_id: 'nabhan@vz.gay',
        item_id: 'mg-ronin-senja',
        progress_pct: 40,
        reading_xp: 80,
        updated_at: '2026-12-07 14:00:00',
        category: 'manga',
      },
      {
        // VZ Mail (@imy.li) fallback
        user_id: 'nabhan@imy.li',
        item_id: 'sc-karbon-mangrove',
        progress_pct: 100,
        reading_xp: 300,
        updated_at: '2026-12-09 11:00:00',
        category: 'science',
      },
    ],
  });

  const booksShard = createMockReadOnlyD1({
    shardTable: 'books_catalog',
    shardRows: [{ id: 'bk-atlas-maritim', author: 'nabhan@vz.gay', updated_at: '2026-12-08 09:00:00' }],
  });
  const comicShard = createMockReadOnlyD1({
    shardTable: 'comic_series',
    shardRows: [{ id: 'cm-langit-jakarta', author: 'studio-lain', updated_at: '2026-12-01 00:00:00' }],
  });
  const mangaShard = createMockReadOnlyD1({
    shardTable: 'manga_volumes',
    shardRows: [{ id: 'mg-ronin-senja', author: 'studio-manga', updated_at: '2026-12-01 00:00:00' }],
  });
  const scienceShard = createMockReadOnlyD1({
    shardTable: 'science_monographs',
    shardRows: [{ id: 'sc-karbon-mangrove', author: 'tim-ekologi', updated_at: '2026-12-01 00:00:00' }],
  });

  const bindings = {
    master: master.db,
    books: booksShard.db,
    comic: comicShard.db,
    manga: mangaShard.db,
    science: scienceShard.db,
  };
  const identityCandidates = ['vz_sub_01', 'auth0|legacy-01', 'nabhan@vz.gay', 'nabhan@imy.li'];

  const hubSummary = await buildReadOnlyUserSummary({
    serviceId: 'library',
    bindings,
    identityCandidates,
  });
  assert.equal(hubSummary.ok, true);
  assert.equal(hubSummary.serviceId, 'library');
  assert.equal(hubSummary.hasActivity, true);
  assert.match(hubSummary.summaryId, /4 koleksi tersimpan/);
  assert.equal(hubSummary.lastActivityAt, '2026-12-09T11:00:00.000Z');

  const booksSummary = await buildReadOnlyUserSummary({
    serviceId: 'books',
    bindings,
    identityCandidates,
  });
  assert.equal(booksSummary.hasActivity, true);
  assert.equal(booksSummary.serviceId, 'books');
  assert.match(booksSummary.summaryId, /1 buku tersimpan/);

  const comicSummary = await buildReadOnlyUserSummary({
    serviceId: 'comic',
    bindings,
    identityCandidates,
  });
  assert.equal(comicSummary.hasActivity, true);
  assert.match(comicSummary.summaryId, /1 komik tersimpan/);

  const mangaSummary = await buildReadOnlyUserSummary({
    serviceId: 'manga',
    bindings,
    identityCandidates,
  });
  assert.equal(mangaSummary.hasActivity, true);
  assert.match(mangaSummary.summaryId, /1 manga tersimpan/);

  const scienceSummary = await buildReadOnlyUserSummary({
    serviceId: 'science-knowledge',
    bindings,
    identityCandidates,
  });
  assert.equal(scienceSummary.hasActivity, true);
  assert.match(scienceSummary.summaryId, /1 artikel sains tersimpan/);
});

test('handleInternalUserSummaryRequest enforces secret, identity headers, and returns ok:true payload', async () => {
  const master = createMockReadOnlyD1({
    bookmarks: [
      {
        user_id: 'auth0|legacy-77',
        item_id: 'sc-hidrologi-01',
        progress_pct: 80,
        reading_xp: 150,
        updated_at: '2026-12-09 10:00:00',
        category: 'science',
      },
    ],
  });

  // 503 when INTERNAL_RPC_SECRET is missing
  const unconfigured = await handleInternalUserSummaryRequest(
    new Request('https://internal.vz.gay/internal/v1/user-summary?serviceId=library'),
    {},
  );
  assert.equal(unconfigured.status, 503);

  // 401 when secret does not match
  const unauthorized = await handleInternalUserSummaryRequest(
    new Request('https://internal.vz.gay/internal/v1/user-summary?serviceId=library', {
      headers: {
        'X-VZ-Internal-Secret': 'wrong-secret',
        'X-VZ-User-Sub': 'vz_77',
      },
    }),
    { INTERNAL_RPC_SECRET: 'real-internal-secret-xyz' },
  );
  assert.equal(unauthorized.status, 401);

  // 400 when no identity headers provided
  const missingIdentity = await handleInternalUserSummaryRequest(
    new Request('https://internal.vz.gay/internal/v1/user-summary?serviceId=library', {
      headers: { 'X-VZ-Internal-Secret': 'real-internal-secret-xyz' },
    }),
    { INTERNAL_RPC_SECRET: 'real-internal-secret-xyz' },
  );
  assert.equal(missingIdentity.status, 400);

  // 200 with valid secret and legacy sub header + X-VZ-User-VzMail
  const okResp = await handleInternalUserSummaryRequest(
    new Request(
      'https://internal.vz.gay/internal/v1/user-summary?serviceId=science-knowledge&domain=science.vz.gay',
      {
        headers: {
          'X-VZ-Internal-Secret': 'real-internal-secret-xyz',
          'X-VZ-User-Sub': 'vz_77',
          'X-VZ-Legacy-Sub': 'auth0|legacy-77',
          'X-VZ-User-Email': 'peneliti@vz.gay',
          'X-VZ-User-VzMail': 'peneliti@imy.li',
        },
      },
    ),
    {
      INTERNAL_RPC_SECRET: 'real-internal-secret-xyz',
      LIBRARY_DB: master.db,
    },
  );
  assert.equal(okResp.status, 200);
  const body = (await okResp.json()) as {
    ok: boolean;
    serviceId: string;
    hasActivity: boolean;
    summaryId: string;
  };
  assert.equal(body.ok, true);
  assert.equal(body.serviceId, 'science-knowledge');
  assert.equal(body.hasActivity, true);
  assert.match(body.summaryId, /1 artikel sains tersimpan/);
});
