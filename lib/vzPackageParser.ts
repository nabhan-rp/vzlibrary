import { unzipSync, zipSync } from 'fflate';
import { parseVzDeskMarkdown } from './libraryEngine';
import type { CatalogCategory, SourceEcosystem } from './types';

export const VZ_PACKAGE_SCHEMA = 'vz-desk-package-v2' as const;
export const VZ_SHORTCUT_SCHEMA = 'vz-desk-shortcut-v1' as const;

export const MAX_VZ_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB upload cap
export const MAX_VZ_UNCOMPRESSED_JSON_BYTES = 1 * 1024 * 1024; // 1 MB JSON entry cap (ZIP-bomb guard)
export const MAX_VZ_ZIP_ENTRIES = 64;

export const VZ_NATIVE_EXTENSIONS = [
  '.vzdoc',
  '.vzpress',
  '.vzdiary',
  '.vzcite',
  '.vzsheet',
  '.vzslide',
  '.vzform',
  '.vzflow',
  '.vzdraw',
  '.vzcraft',
  '.vzdesign',
  '.vzmotion',
  '.vzmath',
  '.vzekon',
  '.vzmetric',
  '.vzchat',
  '.vzgroup',
  '.vzcontact',
  '.vzdesk',
  '.vzbook',
  '.vzcomic',
  '.vzmanga',
  '.vzdoc.json',
  '.vzcite.json',
] as const;

export const VZ_FILE_INPUT_ACCEPT = [
  ...VZ_NATIVE_EXTENSIONS,
  '.md',
  '.markdown',
].join(',');

export type VzPackageKind =
  | 'vz-package-v2'
  | 'vz-shortcut-v1'
  | 'vz-legacy-json'
  | 'vz-markdown'
  | 'markdown-file';

export interface ParsedVzImportResult {
  kind: VzPackageKind;
  fileName: string;
  extension: string;
  detectedApp: string;
  checksumVerified: boolean | null;
  embeddedAssetCount: number;
  title: string;
  subtitle: string;
  author: string;
  category: CatalogCategory;
  summary: string;
  body: string;
  subjects: string[];
  formats: string[];
  isbnOrDoi: string;
  sourceEcosystem: SourceEcosystem;
  sourceUrl?: string;
  warnings: string[];
}

export function extractFileExtension(fileName: string): string {
  const lower = String(fileName || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower.endsWith('.vzdoc.json')) return '.vzdoc.json';
  if (lower.endsWith('.vzcite.json')) return '.vzcite.json';
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot) : '';
}

export function isAcceptedVzOrMarkdownFile(fileName: string): boolean {
  const lower = String(fileName || '').trim().toLowerCase();
  if (!lower) return false;
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return true;
  if (lower.endsWith('.vzdoc.json') || lower.endsWith('.vzcite.json')) return true;
  // Accept any `.vz<alphanumeric>` extension (matches .vzdoc, .vzpress, .vzcite, .vzdesk, .vzbook, etc.)
  return /\.vz[a-z0-9]{1,16}$/i.test(lower);
}

export function isZipMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export function isTrustedVzShortcutUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'vz.gay' || host.endsWith('.vz.gay');
  } catch {
    return false;
  }
}

function safeJsonParse<T>(rawText: string): T {
  return JSON.parse(rawText, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      return undefined;
    }
    return value;
  }) as T;
}

function hasUnsafeZipPath(entryPath: string): boolean {
  if (!entryPath || entryPath.includes('\0')) return true;
  const normalized = entryPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || normalized.includes('../') || normalized === '..') {
    return true;
  }
  return false;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function stripHtmlToPlainText(raw: string): string {
  return raw
    .replace(/\0/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|blockquote|tr|section|article)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function mapAppTypeToCategory(
  appType: string | undefined,
  extension: string,
  tags: string[],
): CatalogCategory {
  const lowerExt = extension.toLowerCase();
  const lowerType = String(appType || '').toLowerCase();
  const lowerTags = tags.map((t) => t.toLowerCase());

  if (lowerExt === '.vzmanga' || lowerTags.includes('manga') || lowerTags.includes('rtl')) {
    return 'manga';
  }
  if (
    lowerExt === '.vzcomic' ||
    lowerTags.includes('comic') ||
    lowerTags.includes('komik') ||
    ['draw', 'design', 'craft', 'motion', 'flowcharts'].includes(lowerType) ||
    ['.vzdraw', '.vzdesign', '.vzcraft', '.vzmotion', '.vzflow'].includes(lowerExt)
  ) {
    return 'comic';
  }
  if (
    lowerExt === '.vzcite' ||
    lowerExt === '.vzcite.json' ||
    ['sheets', 'math', 'ekonometrics', 'metrics', 'cite'].includes(lowerType) ||
    ['.vzsheet', '.vzmath', '.vzekon', '.vzmetric'].includes(lowerExt) ||
    lowerTags.some((t) => t.includes('science') || t.includes('riset') || t.includes('vz-cite'))
  ) {
    return 'science';
  }
  return 'books';
}

function mapAppDisplayName(appType: string | undefined, extension: string): string {
  const extLabels: Record<string, string> = {
    '.vzdoc': 'VZ Docs',
    '.vzdoc.json': 'VZ Docs (Legacy JSON)',
    '.vzpress': 'VZ Press',
    '.vzdiary': 'VZ Diary',
    '.vzcite': 'VZ Cite',
    '.vzcite.json': 'VZ Cite (Legacy JSON)',
    '.vzsheet': 'VZ Sheets',
    '.vzslide': 'VZ Slides',
    '.vzform': 'VZ Forms',
    '.vzflow': 'VZ Flowcharts',
    '.vzdraw': 'VZ Draw',
    '.vzcraft': 'VZ Craft',
    '.vzdesign': 'VZ Design',
    '.vzmotion': 'VZ Motion',
    '.vzmath': 'VZ Math',
    '.vzekon': 'VZ Ekonometrics',
    '.vzmetric': 'VZ Metrics',
    '.vzchat': 'VZ Chat',
    '.vzgroup': 'VZ Groups',
    '.vzcontact': 'VZ Contacts',
    '.vzdesk': 'VZ Desk Cloud Shortcut',
    '.vzbook': 'VZ Books Package',
    '.vzcomic': 'VZ Comic Package',
    '.vzmanga': 'VZ Manga Package',
  };
  if (extLabels[extension]) return extLabels[extension];
  if (appType) return `VZ ${appType.charAt(0).toUpperCase()}${appType.slice(1)}`;
  return 'VZ Desk Package';
}

function extractReadableBodyFromPayload(
  payload: Record<string, unknown> | undefined,
  fallbackTitle: string,
): { body: string; isbnOrDoi: string; extraSubjects: string[] } {
  if (!payload || typeof payload !== 'object') {
    return { body: '', isbnOrDoi: '', extraSubjects: [] };
  }

  const sections: string[] = [];
  let isbnOrDoi = '';
  const extraSubjects: string[] = [];

  if (typeof payload.isbn === 'string') isbnOrDoi = payload.isbn.trim();
  else if (typeof payload.doi === 'string') isbnOrDoi = payload.doi.trim();
  else if (typeof payload.isbnOrDoi === 'string') isbnOrDoi = payload.isbnOrDoi.trim();

  // 1. VZ Docs (`docContent`) or direct `content` / `markdown` / `body`
  const directText =
    typeof payload.docContent === 'string'
      ? payload.docContent
      : typeof payload.markdown === 'string'
        ? payload.markdown
        : typeof payload.content === 'string'
          ? payload.content
          : typeof payload.body === 'string'
            ? payload.body
            : '';

  if (directText.trim()) {
    const cleaned = /<[a-z][\s\S]*>/i.test(directText)
      ? stripHtmlToPlainText(directText)
      : directText.trim();
    if (cleaned) sections.push(cleaned);
  }

  // 2. VZ Diary (`diaryData`)
  const diary = payload.diaryData as Record<string, unknown> | undefined;
  if (diary && typeof diary === 'object') {
    const entries = Array.isArray(diary.entries) ? diary.entries : [];
    for (const entry of entries.slice(0, 20)) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const heading = [e.date, e.title].filter((x) => typeof x === 'string' && x.trim()).join(' — ');
      const text = typeof e.content === 'string' ? stripHtmlToPlainText(e.content) : '';
      if (heading || text) sections.push([heading, text].filter(Boolean).join('\n'));
    }
    if (typeof diary.content === 'string' && diary.content.trim()) {
      sections.push(stripHtmlToPlainText(diary.content));
    }
  }

  // 3. VZ Press (`pressData`)
  const press = payload.pressData as Record<string, unknown> | undefined;
  if (press && typeof press === 'object') {
    if (typeof press.summary === 'string' && press.summary.trim()) {
      sections.push(stripHtmlToPlainText(press.summary));
    }
    const blocks = Array.isArray(press.blocks)
      ? press.blocks
      : Array.isArray(press.sections)
        ? press.sections
        : Array.isArray(press.articles)
          ? press.articles
          : [];
    for (const blk of blocks.slice(0, 30)) {
      if (!blk || typeof blk !== 'object') continue;
      const b = blk as Record<string, unknown>;
      const text = [b.heading, b.title, b.text, b.body, b.content]
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => stripHtmlToPlainText(String(x)))
        .join('\n');
      if (text) sections.push(text);
    }
  }

  // 4. VZ Slides (`presentationData`)
  const pres = payload.presentationData as Record<string, unknown> | undefined;
  if (pres && typeof pres === 'object' && Array.isArray(pres.slides)) {
    pres.slides.slice(0, 25).forEach((slide, idx) => {
      if (!slide || typeof slide !== 'object') return;
      const s = slide as Record<string, unknown>;
      const title = typeof s.title === 'string' ? s.title.trim() : `Slide ${idx + 1}`;
      const body = [s.subtitle, s.content, s.notes]
        .filter((x) => typeof x === 'string' && x.trim())
        .map((x) => stripHtmlToPlainText(String(x)))
        .join('\n');
      sections.push(`${title}${body ? `\n${body}` : ''}`);
    });
  }

  // 5. VZ Sheets / Ekonometrics / Metrics / Math
  const sheet = payload.sheetData as Record<string, unknown> | undefined;
  if (sheet && typeof sheet === 'object') {
    extraSubjects.push('Dataset Terbuka');
    const cells = sheet.cells as Record<string, unknown> | undefined;
    if (cells && typeof cells === 'object') {
      const entries = Object.entries(cells).slice(0, 40);
      if (entries.length > 0) {
        const preview = entries
          .map(([coord, val]) => {
            if (val && typeof val === 'object' && 'value' in (val as Record<string, unknown>)) {
              return `${coord}: ${String((val as Record<string, unknown>).value ?? '')}`;
            }
            return `${coord}: ${String(val ?? '')}`;
          })
          .join(' | ');
        sections.push(`Cuplikan Lembar Kerja VZ Sheets (${entries.length} sel):\n${preview}`);
      }
    }
  }

  const mathData = payload.mathData as Record<string, unknown> | undefined;
  if (mathData && typeof mathData === 'object') {
    extraSubjects.push('Matematika');
    const exprs = Array.isArray(mathData.expressions)
      ? mathData.expressions
      : Array.isArray(mathData.cells)
        ? mathData.cells
        : [];
    const lines = exprs
      .slice(0, 25)
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          return [obj.label, obj.latex, obj.expression, obj.result, obj.note]
            .filter((v) => typeof v === 'string' && v.trim())
            .join(' = ');
        }
        return '';
      })
      .filter(Boolean);
    if (lines.length > 0) sections.push(lines.join('\n'));
  }

  const ekon = payload.ekonometricsData as Record<string, unknown> | undefined;
  if (ekon && typeof ekon === 'object') {
    extraSubjects.push('Ekonometrika');
    if (typeof ekon.notes === 'string' && ekon.notes.trim()) {
      sections.push(stripHtmlToPlainText(ekon.notes));
    }
    if (typeof ekon.modelSummary === 'string' && ekon.modelSummary.trim()) {
      sections.push(ekon.modelSummary.trim());
    }
  }

  // 6. VZ Cite (`citations` array or JSON inside `docContent`)
  const citations = Array.isArray(payload.citations) ? payload.citations : [];
  if (citations.length > 0) {
    extraSubjects.push('Bibliografi');
    const citeLines = citations
      .slice(0, 25)
      .map((c, i) => {
        if (!c || typeof c !== 'object') return '';
        const rec = c as Record<string, unknown>;
        if (!isbnOrDoi && typeof rec.doi === 'string' && rec.doi.trim()) {
          isbnOrDoi = rec.doi.trim();
        }
        return `${i + 1}. ${[rec.author, rec.year ? `(${rec.year})` : '', rec.title, rec.publisher]
          .filter(Boolean)
          .join(' ')}`;
      })
      .filter(Boolean);
    if (citeLines.length > 0) sections.push(citeLines.join('\n\n'));
  }

  // 7. VZ Comic / Manga / Draw panels or scenes
  const panels = Array.isArray(payload.panels) ? payload.panels : [];
  if (panels.length > 0) {
    for (const p of panels.slice(0, 20)) {
      if (!p || typeof p !== 'object') continue;
      const rec = p as Record<string, unknown>;
      const line = [rec.caption, rec.sceneNotes, Array.isArray(rec.dialogue) ? rec.dialogue.join(' ') : '']
        .filter((v) => typeof v === 'string' && v.trim())
        .join(' — ');
      if (line) sections.push(line);
    }
  }

  // Fallback for visual/structured VZ Desk types when only JSON metadata exists
  if (sections.length === 0) {
    const fallbackNote = [
      `Berkas paket terstruktur VZ Desk untuk "${fallbackTitle}".`,
      `Diimpor ke katalog VZ Library agar dapat ditelusuri, dikutip, dan dibaca dalam ruang baca 2D maupun Flipbook 3D.`,
    ].join('\n\n');
    sections.push(fallbackNote);
  }

  return {
    body: sections.join('\n\n').slice(0, 100_000).trim(),
    isbnOrDoi,
    extraSubjects,
  };
}

function buildFallbackSummary(body: string, title: string, appLabel: string): string {
  const firstClean = body
    .replace(/^#+\s+.+$/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
  if (firstClean.length >= 15) return firstClean;
  return `Dokumen "${title}" yang diimpor langsung dari ${appLabel} ke katalog terbuka VZ Library.`;
}

function cleanFileBaseTitle(fileName: string): string {
  return fileName
    .replace(/\.(vzdoc\.json|vzcite\.json|vz[a-z0-9]+|md|markdown)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

/**
 * Unified, security-hardened parser for VZ Desk `.vz*` native packages (ZIP v2,
 * `.vzdesk` cloud shortcuts, legacy `.vzdoc.json`/`.vzcite.json`, UTF-8 Markdown `.vz*`)
 * as well as standard `.md` / `.markdown` files with YAML frontmatter.
 */
export async function parseVzUploadFile(
  bytes: Uint8Array,
  fileName: string,
): Promise<ParsedVzImportResult> {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error('Berkas yang diunggah kosong (0 byte).');
  }
  if (bytes.byteLength > MAX_VZ_UPLOAD_BYTES) {
    throw new Error('Ukuran berkas melebihi batas maksimal 2 MB.');
  }

  const safeName = String(fileName || 'dokumen.vzdoc').trim().slice(0, 180);
  if (!isAcceptedVzOrMarkdownFile(safeName)) {
    throw new Error(
      'Ekstensi berkas tidak didukung. Unggah berkas berekstensi .vz* (seperti .vzdoc, .vzpress, .vzdiary, .vzcite, .vzsheet, .vzdesk) atau .md.',
    );
  }

  const extension = extractFileExtension(safeName);
  const warnings: string[] = [];

  // 1. VZ Desk Native Open Package v2 (ZIP container)
  if (isZipMagicBytes(bytes)) {
    let entries: Record<string, Uint8Array>;
    try {
      let seenCount = 0;
      let totalUncompressed = 0;
      entries = unzipSync(bytes, {
        filter(file) {
          seenCount += 1;
          if (seenCount > MAX_VZ_ZIP_ENTRIES) {
            throw new Error('Arsip .vz* berisi terlalu banyak entri (maksimal 64 berkas).');
          }
          if (hasUnsafeZipPath(file.name)) {
            throw new Error('Arsip .vz* ditolak karena memuat jalur berkas yang tidak aman.');
          }
          // Only inflate metadata/text entries needed for import; skip large binary media blobs
          const lowerName = file.name.toLowerCase();
          const shouldRead =
            lowerName === 'manifest.json' ||
            lowerName === 'content.json' ||
            lowerName === 'mimetype' ||
            lowerName.endsWith('.md');
          if (!shouldRead) return false;
          totalUncompressed += file.originalSize || 0;
          if (totalUncompressed > MAX_VZ_UNCOMPRESSED_JSON_BYTES * 2) {
            throw new Error('Ukuran konten terdekompresi melebihi batas aman 2 MB.');
          }
          return true;
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Arsip .vz*') || msg.includes('batas aman')) {
        throw err;
      }
      throw new Error('Arsip ZIP .vz* rusak atau tidak dapat dibongkar.');
    }

    const decoder = new TextDecoder('utf-8', { fatal: false });
    const manifestBytes = entries['manifest.json'];
    const contentBytes = entries['content.json'];

    if (!manifestBytes || !contentBytes) {
      // Fallback: check if a .md file sits directly inside the .vz* ZIP archive
      const mdKey = Object.keys(entries).find((k) => k.toLowerCase().endsWith('.md'));
      if (mdKey && entries[mdKey]) {
        const mdText = decoder.decode(entries[mdKey]);
        const parsedMd = parseVzDeskMarkdown(mdText);
        const title = parsedMd.title || cleanFileBaseTitle(safeName) || 'Naskah VZ Desk';
        const appLabel = mapAppDisplayName(undefined, extension);
        return {
          kind: 'vz-package-v2',
          fileName: safeName,
          extension,
          detectedApp: appLabel,
          checksumVerified: null,
          embeddedAssetCount: 0,
          title,
          subtitle: parsedMd.subtitle || `Ekspor ${appLabel} (${extension})`,
          author: parsedMd.author || 'Kontributor VZ Desk',
          category: parsedMd.category,
          summary: parsedMd.summary || buildFallbackSummary(parsedMd.body, title, appLabel),
          body: parsedMd.body,
          subjects: parsedMd.subjects,
          formats: [extension.toUpperCase(), 'MD'],
          isbnOrDoi: parsedMd.isbnOrDoi,
          sourceEcosystem: 'vzdesk',
          warnings: [
            'Arsip tidak memiliki manifest.json v2; konten diambil dari berkas Markdown di dalamnya.',
          ],
        };
      }
      throw new Error(
        'Paket .vz* tidak valid: manifest.json atau content.json tidak ditemukan di dalam arsip.',
      );
    }

    if (
      manifestBytes.byteLength > MAX_VZ_UNCOMPRESSED_JSON_BYTES ||
      contentBytes.byteLength > MAX_VZ_UNCOMPRESSED_JSON_BYTES
    ) {
      throw new Error('Ukuran manifest.json atau content.json melebihi batas aman 1 MB.');
    }

    let manifest: Record<string, unknown>;
    let contentObj: Record<string, unknown>;
    try {
      manifest = safeJsonParse<Record<string, unknown>>(decoder.decode(manifestBytes));
      contentObj = safeJsonParse<Record<string, unknown>>(decoder.decode(contentBytes));
    } catch {
      throw new Error('Format JSON pada manifest.json atau content.json di dalam paket .vz* rusak.');
    }

    if (manifest.schema && manifest.schema !== VZ_PACKAGE_SCHEMA) {
      warnings.push(`Skema paket "${String(manifest.schema)}" berbeda dari v2 standar; tetap diurai.`);
    }

    // Verify SHA-256 checksum when provided by VZ Desk v2 exporter
    let checksumVerified: boolean | null = null;
    if (typeof manifest.contentSha256 === 'string' && manifest.contentSha256.trim()) {
      const actualSha = await computeSha256Hex(contentBytes);
      if (actualSha.toLowerCase() !== manifest.contentSha256.trim().toLowerCase()) {
        throw new Error(
          'Verifikasi integritas SHA-256 paket .vz* gagal: isi berkas rusak atau telah berubah.',
        );
      }
      checksumVerified = true;
    }

    const appType = String(contentObj.type || manifest.appType || 'docs').toLowerCase();
    const manifestExt =
      typeof manifest.extension === 'string' && /^\.vz[a-z0-9]+$/i.test(manifest.extension)
        ? manifest.extension.toLowerCase()
        : extension;
    const appLabel = mapAppDisplayName(appType, manifestExt);

    const payload = (contentObj.payload && typeof contentObj.payload === 'object'
      ? contentObj.payload
      : {}) as Record<string, unknown>;

    const rawTags = [
      ...(Array.isArray(contentObj.tags) ? contentObj.tags : []),
      ...(Array.isArray(payload.tags) ? payload.tags : []),
    ]
      .map((t) => String(t || '').trim())
      .filter(Boolean);

    const rawTitle = String(
      contentObj.title || manifest.title || cleanFileBaseTitle(safeName) || 'Dokumen VZ Desk',
    ).trim();

    // If VZ Docs payload itself starts with YAML frontmatter Markdown, parse it cleanly too!
    const docContentStr = typeof payload.docContent === 'string' ? payload.docContent.trim() : '';
    const hasFrontmatterInside = /^(\uFEFF)?---\r?\n[\s\S]*?\r?\n---/.test(docContentStr);
    const mdInner = hasFrontmatterInside ? parseVzDeskMarkdown(docContentStr) : null;

    const extracted = extractReadableBodyFromPayload(payload, rawTitle);
    const body = mdInner?.body || extracted.body;
    const subjects = Array.from(
      new Set([
        ...(mdInner?.subjects ?? []),
        ...rawTags.filter((t) => t.toLowerCase() !== 'vz-cite-library'),
        ...extracted.extraSubjects,
      ]),
    ).slice(0, 6);

    const category = mdInner?.category && hasFrontmatterInside
      ? mdInner.category
      : mapAppTypeToCategory(appType, manifestExt, subjects);

    const title = mdInner?.title || rawTitle;
    const author =
      mdInner?.author ||
      (typeof manifest.ownerName === 'string' && manifest.ownerName.trim()
        ? manifest.ownerName.trim()
        : typeof payload.author === 'string' && payload.author.trim()
          ? payload.author.trim()
          : 'Kontributor VZ Desk');

    const subtitle =
      mdInner?.subtitle ||
      (typeof manifest.folder === 'string' && manifest.folder.trim()
        ? `${appLabel} · ${manifest.folder.trim()}`
        : `Paket ${appLabel} (${manifestExt})`);

    const summary =
      mdInner?.summary ||
      (typeof payload.summary === 'string' && payload.summary.trim()
        ? payload.summary.trim()
        : buildFallbackSummary(body, title, appLabel));

    const embeddedAssetCount = Array.isArray(manifest.embeddedAssets)
      ? manifest.embeddedAssets.length
      : 0;

    return {
      kind: 'vz-package-v2',
      fileName: safeName,
      extension: manifestExt,
      detectedApp: appLabel,
      checksumVerified,
      embeddedAssetCount,
      title,
      subtitle,
      author,
      category,
      summary,
      body,
      subjects,
      formats: Array.from(new Set([manifestExt, 'MD', 'EPUB'])).slice(0, 4),
      isbnOrDoi: mdInner?.isbnOrDoi || extracted.isbnOrDoi,
      sourceEcosystem: 'vzdesk',
      warnings,
    };
  }

  // 2. Non-ZIP UTF-8 text: `.vzdesk` shortcut, legacy `.vzdoc.json`/`.vzcite.json`, JSON `.vz*`, or Markdown `.md`/`.vz*`
  const rawText = new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/^\uFEFF/, '');
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Isi berkas kosong setelah dibaca.');
  }

  if (trimmed.startsWith('{')) {
    let parsedJson: Record<string, unknown>;
    try {
      parsedJson = safeJsonParse<Record<string, unknown>>(trimmed);
    } catch {
      throw new Error('Berkas tampak seperti JSON tetapi sintaksnya tidak valid.');
    }

    // 2a. Universal Cloud Shortcut (`.vzdesk` / schema `vz-desk-shortcut-v1`)
    if (
      parsedJson.schema === VZ_SHORTCUT_SCHEMA ||
      parsedJson.kind === 'cloud_shortcut' ||
      extension === '.vzdesk'
    ) {
      const targetUrl = typeof parsedJson.publicUrl === 'string' && parsedJson.publicUrl.trim()
        ? parsedJson.publicUrl.trim()
        : typeof parsedJson.url === 'string'
          ? parsedJson.url.trim()
          : '';

      if (targetUrl && !isTrustedVzShortcutUrl(targetUrl)) {
        throw new Error(
          'Pintasan .vzdesk ditolak: tautan tujuan harus menggunakan protokol HTTPS pada domain *.vz.gay.',
        );
      }

      const appType = String(parsedJson.appType || 'docs').toLowerCase();
      const nativeExt =
        typeof parsedJson.nativeExtension === 'string' && /^\.vz[a-z0-9]+$/i.test(parsedJson.nativeExtension)
          ? parsedJson.nativeExtension.toLowerCase()
          : '.vzdoc';
      const appLabel =
        typeof parsedJson.appName === 'string' && parsedJson.appName.trim()
          ? parsedJson.appName.trim()
          : mapAppDisplayName(appType, nativeExt);
      const title = String(parsedJson.title || cleanFileBaseTitle(safeName) || 'Pintasan VZ Desk').trim();
      const author =
        typeof parsedJson.ownerName === 'string' && parsedJson.ownerName.trim()
          ? parsedJson.ownerName.trim()
          : 'Kontributor VZ Desk';
      const subdomain = String(parsedJson.subdomain || 'desk.vz.gay').trim();

      const body = [
        `Dokumen ini diimpor dari pintasan cloud VZ Desk (${safeName}) pada layanan ${appLabel} (${subdomain}).`,
        targetUrl ? `Tautan sumber dokumen: ${targetUrl}` : '',
        `Anda dapat melengkapi naskah lengkap atau ringkasan bab sebelum menerbitkannya ke katalog VZ Library.`,
      ]
        .filter(Boolean)
        .join('\n\n');

      warnings.push(
        'Berkas .vzdesk adalah pintasan cloud ringan (metadata + tautan). Lengkapi isi naskah di formulir bila ingin teks penuh terbaca offline.',
      );

      return {
        kind: 'vz-shortcut-v1',
        fileName: safeName,
        extension: '.vzdesk',
        detectedApp: `${appLabel} (Cloud Shortcut)`,
        checksumVerified: null,
        embeddedAssetCount: 0,
        title,
        subtitle: `Pintasan ${appLabel} · ${subdomain}`,
        author,
        category: mapAppTypeToCategory(appType, nativeExt, []),
        summary: `Pintasan cloud ${appLabel} untuk "${title}" yang disinkronkan dari ${subdomain} ke VZ Library.`,
        body,
        subjects: ['VZ Desk', appLabel],
        formats: ['.vzdesk', nativeExt],
        isbnOrDoi: '',
        sourceEcosystem: 'vzdesk',
        sourceUrl: targetUrl || undefined,
        warnings,
      };
    }

    // 2b. Legacy v1 JSON envelope (`.vzdoc.json`, `.vzcite.json`, or direct VZ JSON)
    const appType = String(parsedJson.type || parsedJson.appType || 'docs').toLowerCase();
    const appLabel = mapAppDisplayName(appType, extension);
    const payload = (
      parsedJson.payload && typeof parsedJson.payload === 'object'
        ? parsedJson.payload
        : parsedJson
    ) as Record<string, unknown>;
    const rawTags = Array.isArray(parsedJson.tags)
      ? parsedJson.tags.map((t) => String(t).trim()).filter(Boolean)
      : Array.isArray(parsedJson.subjects)
        ? parsedJson.subjects.map((t) => String(t).trim()).filter(Boolean)
        : [];
    const title = String(parsedJson.title || cleanFileBaseTitle(safeName) || 'Dokumen VZ').trim();
    const extracted = extractReadableBodyFromPayload(payload, title);
    const subjects = Array.from(new Set([...rawTags, ...extracted.extraSubjects])).slice(0, 6);
    const author =
      typeof parsedJson.author === 'string' && parsedJson.author.trim()
        ? parsedJson.author.trim()
        : typeof parsedJson.ownerName === 'string' && parsedJson.ownerName.trim()
          ? parsedJson.ownerName.trim()
          : 'Kontributor VZ Desk';
    const summary =
      typeof parsedJson.summary === 'string' && parsedJson.summary.trim()
        ? parsedJson.summary.trim()
        : buildFallbackSummary(extracted.body, title, appLabel);

    return {
      kind: 'vz-legacy-json',
      fileName: safeName,
      extension,
      detectedApp: appLabel,
      checksumVerified: null,
      embeddedAssetCount: 0,
      title,
      subtitle:
        typeof parsedJson.subtitle === 'string' && parsedJson.subtitle.trim()
          ? parsedJson.subtitle.trim()
          : `Impor ${appLabel}`,
      author,
      category: mapAppTypeToCategory(appType, extension, subjects),
      summary,
      body: extracted.body,
      subjects,
      formats: Array.from(new Set([extension, 'JSON', 'MD'])).slice(0, 4),
      isbnOrDoi: extracted.isbnOrDoi,
      sourceEcosystem: 'vzdesk',
      warnings,
    };
  }

  // 3. Plain UTF-8 Markdown + YAML frontmatter (`.md`, `.markdown`, or text-based `.vz*`)
  const parsedMd = parseVzDeskMarkdown(trimmed);
  const isMdExt = extension === '.md' || extension === '.markdown';
  const appLabel = isMdExt ? 'Markdown + YAML (VZ Desk)' : mapAppDisplayName(undefined, extension);
  const title = parsedMd.title || cleanFileBaseTitle(safeName) || 'Naskah VZ Desk';

  if (!parsedMd.body || parsedMd.body.length < 20) {
    throw new Error(
      'Isi naskah pada berkas terlalu singkat (minimal 20 karakter) atau format berkas tidak terbaca.',
    );
  }

  return {
    kind: isMdExt ? 'markdown-file' : 'vz-markdown',
    fileName: safeName,
    extension: extension || '.md',
    detectedApp: appLabel,
    checksumVerified: null,
    embeddedAssetCount: 0,
    title,
    subtitle: parsedMd.subtitle || `Ekspor ${appLabel}`,
    author: parsedMd.author || '',
    category: isMdExt
      ? parsedMd.category
      : mapAppTypeToCategory(undefined, extension, parsedMd.subjects),
    summary: parsedMd.summary || buildFallbackSummary(parsedMd.body, title, appLabel),
    body: parsedMd.body,
    subjects: parsedMd.subjects,
    formats: isMdExt ? ['MD', 'EPUB', 'PDF'] : [extension, 'MD'],
    isbnOrDoi: parsedMd.isbnOrDoi,
    sourceEcosystem: 'vzdesk',
    warnings,
  };
}

/**
 * Generates an authentic VZ Desk v2 `.vzdoc` ZIP archive (with ISO `mimetype`,
 * `manifest.json` + SHA-256 integrity hash, and `content.json`) for testing or sample download.
 */
export async function createSampleVzDocPackageBytes(options?: {
  title?: string;
  author?: string;
  appType?: 'docs' | 'press' | 'diary' | 'sheets';
  extension?: '.vzdoc' | '.vzpress' | '.vzdiary' | '.vzsheet' | '.vzcite';
  contentText?: string;
  tags?: string[];
}): Promise<{ fileName: string; bytes: Uint8Array; sha256: string }> {
  const title = options?.title ?? 'Catatan Arsitektur Perpustakaan Edge Nusantara';
  const author = options?.author ?? 'Tim Kurasi VZ Desk';
  const appType = options?.appType ?? 'docs';
  const extension = options?.extension ?? '.vzdoc';
  const tags = options?.tags ?? ['Arsitektur Edge', 'VZ Desk', 'Literasi Terbuka'];
  const contentText =
    options?.contentText ??
    [
      'Paket .vzdoc v2 ini mengikuti spesifikasi Open Package VZ Desk (mimetype, manifest.json dengan integritas SHA-256, dan content.json terkompresi DEFLATE).',
      'Ketika diunggah ke VZ Library, seluruh metadata penulis, tag subjek, serta isi bab otomatis diekstrak agar siap dibaca pada Pembaca 2D Klasik maupun Studio Flipbook 3D.',
    ].join('\n\n');

  const contentObject = {
    schema: VZ_PACKAGE_SCHEMA,
    schemaVersion: '2.0.0',
    type: appType,
    title,
    folder: 'Publikasi VZ Library',
    tags,
    payload: {
      docContent: contentText,
      tags,
    },
  };

  const encoder = new TextEncoder();
  const contentBytes = encoder.encode(JSON.stringify(contentObject, null, 2));
  const sha256 = await computeSha256Hex(contentBytes);
  const now = new Date().toISOString();

  const manifest = {
    schema: VZ_PACKAGE_SCHEMA,
    schemaVersion: '2.0.0',
    appId: `desk-${appType}`,
    appType,
    extension,
    mimeType: `application/vnd.vzdesk.${appType}+zip`,
    subdomain: `${appType}.vz.gay`,
    ownerName: author,
    title,
    folder: 'Publikasi VZ Library',
    version: 1,
    contentSha256: sha256,
    createdAt: now,
    updatedAt: now,
    exportedAt: now,
    embeddedAssets: [],
  };

  const manifestBytes = encoder.encode(JSON.stringify(manifest, null, 2));
  const mimeBytes = encoder.encode(manifest.mimeType);

  const bytes = zipSync({
    mimetype: [mimeBytes, { level: 0 }],
    'manifest.json': [manifestBytes, { level: 6 }],
    'content.json': [contentBytes, { level: 6 }],
  });

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return {
    fileName: `${slug || 'contoh-dokumen'}${extension}`,
    bytes,
    sha256,
  };
}
