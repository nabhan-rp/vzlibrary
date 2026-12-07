import assert from 'node:assert/strict';
import test from 'node:test';
import { zipSync } from 'fflate';
import { parseVzDeskMarkdown, validateAndBuildSubmission } from './libraryEngine';
import {
  createSampleVzDocPackageBytes,
  isAcceptedVzOrMarkdownFile,
  MAX_VZ_UPLOAD_BYTES,
  parseVzUploadFile,
  VZ_PACKAGE_SCHEMA,
  VZ_SHORTCUT_SCHEMA,
} from './vzPackageParser';

test('createSampleVzDocPackageBytes & parseVzUploadFile unpack valid v2 .vzdoc ZIP with SHA-256 verification', async () => {
  const pkg = await createSampleVzDocPackageBytes({
    title: 'Monograf Arsitektur VZ Desk',
    author: 'Nadia Kusuma',
    appType: 'docs',
    extension: '.vzdoc',
    tags: ['Arsitektur', 'Cloudflare'],
  });

  const parsed = await parseVzUploadFile(pkg.bytes, pkg.fileName);
  assert.equal(parsed.kind, 'vz-package-v2');
  assert.equal(parsed.checksumVerified, true);
  assert.equal(parsed.title, 'Monograf Arsitektur VZ Desk');
  assert.equal(parsed.author, 'Nadia Kusuma');
  assert.equal(parsed.category, 'books');
  assert.ok(parsed.formats.includes('.vzdoc'));
  assert.ok(parsed.body.length > 40);

  const built = validateAndBuildSubmission({
    title: parsed.title,
    subtitle: parsed.subtitle,
    author: parsed.author,
    category: parsed.category,
    summary: parsed.summary,
    contentBody: parsed.body,
    formats: parsed.formats,
    subjects: parsed.subjects,
    sourceEcosystem: parsed.sourceEcosystem,
  });
  assert.equal(built.ok, true);
});

test('parseVzUploadFile rejects .vz* ZIP with tampered SHA-256 checksum', async () => {
  const enc = new TextEncoder();
  const manifest = {
    schema: VZ_PACKAGE_SCHEMA,
    schemaVersion: '2.0.0',
    appType: 'docs',
    extension: '.vzdoc',
    title: 'Tampered Doc',
    contentSha256: '0000000000000000000000000000000000000000000000000000000000000000',
  };
  const content = {
    schema: VZ_PACKAGE_SCHEMA,
    type: 'docs',
    title: 'Tampered Doc',
    payload: { docContent: 'Isi dokumen yang telah dimodifikasi secara tidak sah.' },
  };
  const bytes = zipSync({
    'manifest.json': enc.encode(JSON.stringify(manifest)),
    'content.json': enc.encode(JSON.stringify(content)),
  });

  await assert.rejects(() => parseVzUploadFile(bytes, 'rusak.vzdoc'), /SHA-256/i);
});

test('parseVzUploadFile rejects ZIP archives containing path traversal entries', async () => {
  const enc = new TextEncoder();
  const bytes = zipSync({
    '../evil.txt': enc.encode('traversal'),
    'manifest.json': enc.encode('{}'),
    'content.json': enc.encode('{}'),
  });

  await assert.rejects(() => parseVzUploadFile(bytes, 'unsafe.vzdoc'), /jalur berkas yang tidak aman/i);
});

test('parseVzUploadFile parses trusted .vzdesk cloud shortcut and rejects untrusted URLs', async () => {
  const enc = new TextEncoder();
  const validShortcut = {
    schema: VZ_SHORTCUT_SCHEMA,
    schemaVersion: '1.0.0',
    kind: 'cloud_shortcut',
    docId: 'doc-123',
    appType: 'sheets',
    appName: 'VZ Sheets',
    nativeExtension: '.vzsheet',
    subdomain: 'sheets.vz.gay',
    url: 'https://sheets.vz.gay/?doc=doc-123',
    title: 'Dataset Karbon Biru 2026',
    ownerName: 'Dr. Arini',
  };

  const parsed = await parseVzUploadFile(
    enc.encode(JSON.stringify(validShortcut)),
    'dataset-karbon.vzdesk',
  );
  assert.equal(parsed.kind, 'vz-shortcut-v1');
  assert.equal(parsed.category, 'science');
  assert.equal(parsed.sourceUrl, 'https://sheets.vz.gay/?doc=doc-123');
  assert.ok(parsed.warnings.length >= 1);

  const maliciousShortcut = {
    ...validShortcut,
    url: 'https://evil.example.com/phish',
  };
  await assert.rejects(
    () => parseVzUploadFile(enc.encode(JSON.stringify(maliciousShortcut)), 'phish.vzdesk'),
    /\*\.vz\.gay/i,
  );
});

test('parseVzUploadFile parses legacy .vzcite.json and strips prototype pollution keys', async () => {
  const enc = new TextEncoder();
  const raw = `{
    "__proto__": {"polluted": true},
    "type": "cite",
    "title": "Bibliografi Ekologi Pesisir",
    "author": "Tim VZ Cite",
    "citations": [
      {"author": "Larasati, S.", "year": 2026, "title": "Atlas Maritim", "doi": "10.5281/zenodo.9999"}
    ]
  }`;
  const parsed = await parseVzUploadFile(enc.encode(raw), 'referensi.vzcite.json');
  assert.equal(parsed.kind, 'vz-legacy-json');
  assert.equal(parsed.category, 'science');
  assert.equal(parsed.isbnOrDoi, '10.5281/zenodo.9999');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('parseVzUploadFile validates extensions and file size limits', async () => {
  assert.equal(isAcceptedVzOrMarkdownFile('naskah.vzdoc'), true);
  assert.equal(isAcceptedVzOrMarkdownFile('komik.vzcomic'), true);
  assert.equal(isAcceptedVzOrMarkdownFile('custom.vznovel'), true);
  assert.equal(isAcceptedVzOrMarkdownFile('catatan.md'), true);
  assert.equal(isAcceptedVzOrMarkdownFile('script.php'), false);
  assert.equal(isAcceptedVzOrMarkdownFile('binary.exe'), false);

  const enc = new TextEncoder();
  await assert.rejects(() => parseVzUploadFile(enc.encode('hello'), 'bad.php'), /tidak didukung/i);
  await assert.rejects(() => parseVzUploadFile(new Uint8Array(0), 'empty.vzdoc'), /kosong/i);
  await assert.rejects(
    () => parseVzUploadFile(new Uint8Array(MAX_VZ_UPLOAD_BYTES + 1), 'huge.vzdoc'),
    /2 MB/i,
  );
});

test('improved parseVzDeskMarkdown handles UTF-8 BOM, YAML block lists, inline arrays, aliases, and H1 deduplication', () => {
  const md = `\uFEFF---
# komentar YAML
title: "Kajian Ekologi Pesisir: Studi Kasus"
authors: Dr. Sekar & Tim
type: sains
subjects:
  - Karbon Biru
  - "Mangrove Nusantara"
abstract: Ringkasan ekologi mangrove dengan daftar YAML multi-baris.
---

# Kajian Ekologi Pesisir: Studi Kasus

Paragraf pembuka yang bersih tanpa pengulangan judul utama di baris pertama.

Paragraf lanjutan mengenai pengukuran sedimen pesisir.`;

  const parsed = parseVzDeskMarkdown(md);
  assert.equal(parsed.title, 'Kajian Ekologi Pesisir: Studi Kasus');
  assert.equal(parsed.author, 'Dr. Sekar & Tim');
  assert.equal(parsed.category, 'science');
  assert.deepEqual(parsed.subjects, ['Karbon Biru', 'Mangrove Nusantara']);
  assert.equal(parsed.summary, 'Ringkasan ekologi mangrove dengan daftar YAML multi-baris.');
  assert.ok(!parsed.body.startsWith('# Kajian Ekologi'), 'duplicate H1 should be stripped cleanly');

  const inlineMd = `---
title: Komik Kota
category: komik
tags: [Grafis, "Urban Story"]
---

Adegan pembuka di atas jembatan penyeberangan saat senja mulai turun.`;
  const parsedInline = parseVzDeskMarkdown(inlineMd);
  assert.equal(parsedInline.category, 'comic');
  assert.deepEqual(parsedInline.subjects, ['Grafis', 'Urban Story']);
});
