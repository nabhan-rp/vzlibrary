import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type D1DatabaseLike,
  type D1PreparedStatementLike,
  ensureShardSchema,
  extractLibraryD1Bindings,
  getBindingNameForShard,
  getLibraryD1Topology,
  getShardDatabase,
  MODULAR_D1_BINDING_SPECS,
  resolveLibraryShardForCategory,
  resolveLibraryShardForHost,
  resolveLibraryShardForSubApp,
  SHARD_DDL_STATEMENTS,
} from './d1Router';

function createMockD1(name: string) {
  const executedSql: string[] = [];

  const db: D1DatabaseLike = {
    prepare(query: string): D1PreparedStatementLike {
      const stmt: D1PreparedStatementLike = {
        bind() {
          return stmt;
        },
        async first() {
          executedSql.push(query);
          return null;
        },
        async run() {
          executedSql.push(query);
          return { success: true };
        },
        async all() {
          executedSql.push(query);
          return { success: true, results: [] };
        },
      };
      return stmt;
    },
    async batch(statements) {
      for (const stmt of statements) {
        await stmt.run();
      }
      return statements.map(() => ({ success: true }));
    },
  };

  return { name, db, executedSql };
}

test('MODULAR_D1_BINDING_SPECS defines exact 5-database modular topology matching wrangler.toml', () => {
  assert.equal(MODULAR_D1_BINDING_SPECS.length, 5);

  const pairs = MODULAR_D1_BINDING_SPECS.map((spec) => [spec.role, spec.binding, spec.databaseName, spec.schemaFile]);
  assert.deepEqual(pairs, [
    ['master', 'LIBRARY_DB', 'vzlibrary-db', 'cloudflare/schema.sql'],
    ['books', 'DB_BOOKS', 'vz_books_db', 'cloudflare/schema-books.sql'],
    ['comic', 'DB_COMIC', 'vz_comic_db', 'cloudflare/schema-comic.sql'],
    ['manga', 'DB_MANGA', 'vz_manga_db', 'cloudflare/schema-manga.sql'],
    ['science', 'DB_SCIENCE', 'vz_science_db', 'cloudflare/schema-science.sql'],
  ]);
});

test('extractLibraryD1Bindings extracts valid 5 D1 bindings and ignores non-D1 values', () => {
  const master = createMockD1('vzlibrary-db');
  const books = createMockD1('vz_books_db');
  const comic = createMockD1('vz_comic_db');
  const manga = createMockD1('vz_manga_db');
  const science = createMockD1('vz_science_db');

  const full = extractLibraryD1Bindings({
    LIBRARY_DB: master.db,
    DB_BOOKS: books.db,
    DB_COMIC: comic.db,
    DB_MANGA: manga.db,
    DB_SCIENCE: science.db,
  });

  assert.equal(getShardDatabase(full, 'master'), master.db);
  assert.equal(getShardDatabase(full, 'books'), books.db);
  assert.equal(getShardDatabase(full, 'comic'), comic.db);
  assert.equal(getShardDatabase(full, 'manga'), manga.db);
  assert.equal(getShardDatabase(full, 'science'), science.db);
  assert.equal(getLibraryD1Topology(full).mode, 'modular_5_d1');
  assert.equal(getLibraryD1Topology(full).totalConfigured, 5);

  const partial = extractLibraryD1Bindings({
    LIBRARY_DB: master.db,
    DB_BOOKS: 'invalid-string',
    DB_COMIC: null,
    DB_MANGA: {},
    DB_SCIENCE: science.db,
  });

  // Greenfield modular rule: missing sub-app shard does NOT fall back to master mono-DB
  assert.equal(getShardDatabase(partial, 'books'), null);
  assert.equal(getShardDatabase(partial, 'comic'), null);
  assert.equal(getShardDatabase(partial, 'manga'), null);
  assert.equal(getShardDatabase(partial, 'science'), science.db);
  assert.equal(getLibraryD1Topology(partial).mode, 'partial_d1');
  assert.equal(getLibraryD1Topology(partial).totalConfigured, 2);

  const empty = extractLibraryD1Bindings(undefined);
  assert.equal(getLibraryD1Topology(empty).mode, 'local_memory');
  assert.equal(getLibraryD1Topology(empty).totalConfigured, 0);
});

test('host, sub-app, and category resolvers map accurately to dedicated modular D1 shards', () => {
  assert.equal(resolveLibraryShardForHost('library.vz.gay'), 'master');
  assert.equal(resolveLibraryShardForHost('books.vz.gay'), 'books');
  assert.equal(resolveLibraryShardForHost('comic.vz.gay'), 'comic');
  assert.equal(resolveLibraryShardForHost('comics.vz.gay'), 'comic');
  assert.equal(resolveLibraryShardForHost('manga.vz.gay'), 'manga');
  assert.equal(resolveLibraryShardForHost('science.vz.gay'), 'science');
  assert.equal(resolveLibraryShardForHost('knowledge.vz.gay'), 'science');

  assert.equal(resolveLibraryShardForSubApp('hub'), 'master');
  assert.equal(resolveLibraryShardForCategory('books'), 'books');
  assert.equal(resolveLibraryShardForCategory('comic'), 'comic');
  assert.equal(resolveLibraryShardForCategory('manga'), 'manga');
  assert.equal(resolveLibraryShardForCategory('science'), 'science');

  assert.equal(getBindingNameForShard('master'), 'LIBRARY_DB');
  assert.equal(getBindingNameForShard('books'), 'DB_BOOKS');
  assert.equal(getBindingNameForShard('comic'), 'DB_COMIC');
  assert.equal(getBindingNameForShard('manga'), 'DB_MANGA');
  assert.equal(getBindingNameForShard('science'), 'DB_SCIENCE');
});

test('ensureShardSchema runs all shard DDL statements once and memoizes per isolate', async () => {
  const scienceDb = createMockD1('vz_science_db');

  const firstRun = await ensureShardSchema(scienceDb.db, 'science');
  assert.equal(firstRun, true);
  assert.equal(scienceDb.executedSql.length, SHARD_DDL_STATEMENTS.science.length);
  assert.ok(scienceDb.executedSql.some((sql) => sql.includes('science_monographs')));
  assert.ok(scienceDb.executedSql.some((sql) => sql.includes('science_datasets')));
  assert.ok(scienceDb.executedSql.some((sql) => sql.includes('science_writing_classes')));

  const secondRun = await ensureShardSchema(scienceDb.db, 'science');
  assert.equal(secondRun, false);
  assert.equal(scienceDb.executedSql.length, SHARD_DDL_STATEMENTS.science.length);
});
