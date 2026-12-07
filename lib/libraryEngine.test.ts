import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_LIBRARY_ITEMS } from './catalogData';
import { getRewritePathForHost, resolveLibraryHost, VZ_JOURNAL_EXTERNAL } from './hostRouter';
import {
  buildVzBuilderEmbedSnippet,
  datasetToCsv,
  filterCatalogItems,
  formatCitation,
  generateAiCrawlerDocument,
  parseVzDeskMarkdown,
  validateAndBuildSubmission,
} from './libraryEngine';

test('multi-host resolver routes all VZ Library subdomains and knowledge alias accurately', () => {
  assert.equal(resolveLibraryHost('library.vz.gay').subApp, 'hub');
  assert.equal(resolveLibraryHost('books.vz.gay').subApp, 'books');
  assert.equal(resolveLibraryHost('comic.vz.gay:443').subApp, 'comic');
  assert.equal(resolveLibraryHost('manga.vz.gay').subApp, 'manga');
  assert.equal(resolveLibraryHost('science.vz.gay').subApp, 'science');
  assert.equal(resolveLibraryHost('knowledge.vz.gay').subApp, 'science');
  assert.equal(resolveLibraryHost('localhost:3000').subApp, 'hub');

  assert.equal(getRewritePathForHost('books.vz.gay', '/'), '/books');
  assert.equal(getRewritePathForHost('comic.vz.gay', '/'), '/comic');
  assert.equal(getRewritePathForHost('manga.vz.gay', '/'), '/manga');
  assert.equal(getRewritePathForHost('science.vz.gay', '/'), '/science');
  assert.equal(getRewritePathForHost('knowledge.vz.gay', '/'), '/science');
  assert.equal(getRewritePathForHost('library.vz.gay', '/'), null);
  assert.equal(getRewritePathForHost('books.vz.gay', '/submit'), null);
});

test('VZ Journal stays an external OJS link', () => {
  assert.equal(VZ_JOURNAL_EXTERNAL.url, 'https://journal.vz.gay');
  assert.match(VZ_JOURNAL_EXTERNAL.statusLabel.en, /OJS/i);
});

test('catalog filtering matches category, search query, and saved set', () => {
  const books = filterCatalogItems(SEED_LIBRARY_ITEMS, { category: 'books' });
  assert.ok(books.length >= 2);
  assert.ok(books.every((b) => b.category === 'books'));

  const mangroveSearch = filterCatalogItems(SEED_LIBRARY_ITEMS, { query: 'mangrove' });
  assert.equal(mangroveSearch.length, 1);
  assert.equal(mangroveSearch[0].category, 'science');

  const savedOnly = filterCatalogItems(SEED_LIBRARY_ITEMS, {
    category: 'saved',
    savedIds: new Set(['mg-observatorium-malam']),
  });
  assert.equal(savedOnly.length, 1);
  assert.equal(savedOnly[0].id, 'mg-observatorium-malam');
});

test('academic citation formatter generates APA, IEEE, BibTeX, and RIS strings', () => {
  const item = SEED_LIBRARY_ITEMS.find((x) => x.id === 'sc-karbon-mangrove');
  assert.ok(item);
  const apa = formatCitation(item, 'apa');
  assert.match(apa, /2026/);
  assert.match(apa, /https:\/\/science\.vz\.gay\//);

  const bibtex = formatCitation(item, 'bibtex');
  assert.match(bibtex, /^@article\{/);
  assert.match(bibtex, /url\s+=\s+\{https:\/\/science\.vz\.gay\//);

  const ris = formatCitation(item, 'ris');
  assert.match(ris, /^TY  - JOUR/);
  assert.match(ris, /ER  - $/);
});

test('CSV export properly formats headers and escapes values', () => {
  const item = SEED_LIBRARY_ITEMS.find((x) => x.id === 'sc-karbon-mangrove');
  assert.ok(item?.dataset);
  const csv = datasetToCsv(item.dataset);
  const lines = csv.split('\n');
  assert.equal(lines.length, item.dataset.rows.length + 1);
  assert.match(lines[0], /Stasiun Pesisir/);
  assert.match(lines[1], /"Muara Angke, DKI"/);
});

test('VZ Desk YAML frontmatter parser extracts structured manuscript fields', () => {
  const md = `---
title: Catatan Lapangan Ekologi
author: Siti Rahma
category: science
subjects: Ekologi, Biologi
doi: 10.5281/vz.2026.99
summary: Ringkasan penelitian ekosistem sungai perkotaan.
---

# Catatan Lapangan Ekologi

Paragraf pertama hasil pengukuran kualitas air sungai.`;

  const parsed = parseVzDeskMarkdown(md);
  assert.equal(parsed.title, 'Catatan Lapangan Ekologi');
  assert.equal(parsed.author, 'Siti Rahma');
  assert.equal(parsed.category, 'science');
  assert.deepEqual(parsed.subjects, ['Ekologi', 'Biologi']);
  assert.equal(parsed.isbnOrDoi, '10.5281/vz.2026.99');
});

test('submission validation rejects empty required fields and unsafe URLs', () => {
  const invalid = validateAndBuildSubmission({
    title: '',
    author: '',
    category: 'books',
    summary: 'too short',
    contentBody: 'short',
    sourceUrl: 'javascript:alert(1)',
  });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.author);
  assert.ok(invalid.errors.summary);
  assert.ok(invalid.errors.contentBody);
  assert.ok(invalid.errors.sourceUrl);

  const valid = validateAndBuildSubmission({
    title: 'Buku Panduan Edge Computing',
    author: 'Nadia Kusuma',
    category: 'books',
    summary: 'Panduan praktis membangun aplikasi Next.js di Cloudflare Workers.',
    contentBody: 'Bab pertama membahas arsitektur multi-host pada ekosistem Cloudflare Workers.',
    sourceEcosystem: 'vzdesk',
  });
  assert.equal(valid.ok, true);
  assert.ok(valid.data);
  assert.equal(valid.data.category, 'books');
  assert.equal(valid.data.sourceEcosystem, 'vzdesk');
});

test('VZ Builder embed generator escapes HTML attributes and blocks XSS payloads', () => {
  const maliciousItem = {
    ...SEED_LIBRARY_ITEMS[0],
    title: 'Buku <script>alert(1)</script> "Kutip"',
  };
  const snippet = buildVzBuilderEmbedSnippet({
    item: maliciousItem,
    mode: 'card',
    theme: 'dark',
    origin: 'javascript:evil()',
  });
  assert.ok(!snippet.includes('<script>'));
  assert.ok(snippet.includes('&lt;script&gt;'));
  assert.ok(snippet.includes('https://library.vz.gay/'));
});

test('AI crawler documents include all subdomains, VZ Journal external notice, and full catalog', () => {
  const llms = generateAiCrawlerDocument('llms');
  const llmsFull = generateAiCrawlerDocument('llms-full');
  const llvm = generateAiCrawlerDocument('llvm');
  const llvmFull = generateAiCrawlerDocument('llvm-full');

  for (const doc of [llms, llmsFull, llvm, llvmFull]) {
    assert.match(doc, /library\.vz\.gay/);
    assert.match(doc, /books\.vz\.gay/);
    assert.match(doc, /comic\.vz\.gay/);
    assert.match(doc, /manga\.vz\.gay/);
    assert.match(doc, /science\.vz\.gay/);
    assert.match(doc, /journal\.vz\.gay/);
    assert.match(doc, /VZ Desk/);
    assert.match(doc, /VZ Builder/);
  }
  assert.ok(llmsFull.length > llms.length);
  assert.ok(llvmFull.length > llvm.length);
  assert.match(llvm, /\/llvm\.txt/);
});
