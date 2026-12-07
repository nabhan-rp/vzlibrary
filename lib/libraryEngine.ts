import { SEED_LIBRARY_ITEMS, WRITING_CLASSES } from './catalogData';
import { PORTAL_BRANDS, VZ_ECOSYSTEM_LINKS, VZ_JOURNAL_EXTERNAL } from './hostRouter';
import type {
  CatalogCategory,
  CitationStyle,
  DatasetTable,
  LibraryItem,
  SubmissionInput,
  ValidationResult,
  VzBuilderEmbedOptions,
} from './types';

export interface CatalogFilterOptions {
  category?: CatalogCategory | 'all' | 'saved';
  query?: string;
  format?: string;
  savedIds?: Set<string>;
}

export function filterCatalogItems(
  items: LibraryItem[],
  options: CatalogFilterOptions,
): LibraryItem[] {
  const { category = 'all', query = '', format = 'all', savedIds } = options;
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedFormat = format.trim().toLowerCase();

  return items.filter((item) => {
    if (category === 'saved') {
      if (!savedIds || !savedIds.has(item.id)) return false;
    } else if (category !== 'all' && item.category !== category) {
      return false;
    }

    if (normalizedFormat && normalizedFormat !== 'all') {
      const hasFormat = item.formats.some((fmt) => fmt.toLowerCase().includes(normalizedFormat));
      if (!hasFormat) return false;
    }

    if (!normalizedQuery) return true;

    const searchable = [
      item.title,
      item.subtitle,
      item.author,
      item.publisher,
      item.accessionNumber,
      item.isbnOrDoi ?? '',
      item.summary.id,
      item.summary.en,
      ...item.subjects,
      ...item.formats,
    ]
      .join(' ')
      .toLowerCase();

    return searchable.includes(normalizedQuery);
  });
}

export function formatCitation(item: LibraryItem, style: CitationStyle): string {
  const hostMap: Record<CatalogCategory, string> = {
    books: 'https://books.vz.gay',
    comic: 'https://comic.vz.gay',
    manga: 'https://manga.vz.gay',
    science: 'https://science.vz.gay',
  };
  const itemUrl = `${hostMap[item.category]}/${item.slug}`;
  const citeKey = `${item.slug.replace(/[^a-z0-9]/gi, '').slice(0, 14)}${item.year}`;
  const identifier = item.isbnOrDoi ? ` ${item.isbnOrDoi}.` : '';

  switch (style) {
    case 'apa':
      return `${item.author} (${item.year}). ${item.title}: ${item.subtitle}. ${item.publisher}.${identifier} ${itemUrl}`;
    case 'ieee':
      return `${item.author}, "${item.title}," ${item.publisher}, ${item.year}.${identifier} [Online]. Available: ${itemUrl}`;
    case 'mla':
      return `${item.author}. ${item.title}. ${item.publisher}, ${item.year}. VZ Library, ${itemUrl}.`;
    case 'chicago':
      return `${item.author}. ${item.year}. ${item.title}: ${item.subtitle}. ${item.publisher}. ${itemUrl}.`;
    case 'ris':
      return [
        item.category === 'science' ? 'TY  - JOUR' : 'TY  - BOOK',
        `TI  - ${item.title}`,
        `AU  - ${item.author}`,
        `PB  - ${item.publisher}`,
        `PY  - ${item.year}`,
        item.isbnOrDoi ? `DO  - ${item.isbnOrDoi}` : `AN  - ${item.accessionNumber}`,
        `UR  - ${itemUrl}`,
        'ER  - ',
      ].join('\n');
    case 'bibtex':
    default:
      return [
        `@${item.category === 'science' ? 'article' : 'book'}{${citeKey},`,
        `  author    = {${item.author}},`,
        `  title     = {${item.title}},`,
        `  publisher = {${item.publisher}},`,
        `  year      = {${item.year}},`,
        `  note      = {${item.accessionNumber}${item.isbnOrDoi ? ` · ${item.isbnOrDoi}` : ''}},`,
        `  url       = {${itemUrl}}`,
        `}`,
      ].join('\n');
  }
}

export function datasetToCsv(dataset: DatasetTable): string {
  const escapeCell = (val: string | number | undefined): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = dataset.columns
    .map((col) => escapeCell(col.unit ? `${col.label} (${col.unit})` : col.label))
    .join(',');
  const lines = dataset.rows.map((row) =>
    dataset.columns.map((col) => escapeCell(row[col.key])).join(','),
  );
  return [header, ...lines].join('\n');
}

export interface ParsedVzDeskMarkdown {
  title: string;
  subtitle: string;
  author: string;
  category: CatalogCategory;
  summary: string;
  subjects: string[];
  isbnOrDoi: string;
  body: string;
}

export function parseVzDeskMarkdown(rawMarkdown: string): ParsedVzDeskMarkdown {
  const cleanedRaw = String(rawMarkdown || '')
    .replace(/^\uFEFF/, '')
    .replace(/\0/g, '')
    .trim();
  const frontmatterMatch = cleanedRaw.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  const meta: Record<string, string> = {};
  const listMeta: Record<string, string[]> = {};
  let body = cleanedRaw;

  if (frontmatterMatch) {
    const yamlBlock = frontmatterMatch[1];
    body = frontmatterMatch[2].trim();
    let activeListKey: string | null = null;

    for (const rawLine of yamlBlock.split(/\r?\n/)) {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine || trimmedLine.startsWith('#')) continue;

      // Support YAML multi-line block lists:
      // subjects:
      //   - Ekologi
      //   - Konservasi
      const listItemMatch = rawLine.match(/^\s*-\s+(.+)$/);
      if (listItemMatch && activeListKey) {
        const cleanedItem = listItemMatch[1].trim().replace(/^["']|["']$/g, '').trim();
        if (cleanedItem) {
          listMeta[activeListKey] = [...(listMeta[activeListKey] ?? []), cleanedItem];
        }
        continue;
      }

      const idx = rawLine.indexOf(':');
      if (idx <= 0) {
        activeListKey = null;
        continue;
      }

      const key = rawLine.slice(0, idx).trim().toLowerCase();
      const rawVal = rawLine.slice(idx + 1).trim();

      if (!rawVal) {
        activeListKey = key;
        continue;
      }

      activeListKey = null;

      // Support inline bracket YAML arrays: subjects: [Ekologi, "Konservasi Air"]
      if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
        const inner = rawVal.slice(1, -1).trim();
        const items = inner
          ? inner
              .split(',')
              .map((part) => part.trim().replace(/^["']|["']$/g, '').trim())
              .filter(Boolean)
          : [];
        listMeta[key] = items;
        meta[key] = items.join(', ');
        continue;
      }

      const unquoted = rawVal.replace(/^["']|["']$/g, '').trim();
      if (key && unquoted) {
        meta[key] = unquoted;
      }
    }
  }

  const headingMatch = body.match(/^#\s+(.+)$/m);
  const title = meta.title || (headingMatch ? headingMatch[1].trim() : '');

  // Avoid repeating the exact frontmatter title as the first `# Title` line of the body
  if (headingMatch && title && headingMatch[1].trim().toLowerCase() === title.trim().toLowerCase()) {
    const stripped = body.replace(/^#\s+.+(?:\r?\n){1,2}/, '').trim();
    if (stripped.length >= 20) {
      body = stripped;
    }
  }

  const rawCategory = (
    meta.category ||
    meta.subapp ||
    meta.collection ||
    meta.type ||
    'books'
  ).toLowerCase();
  const categoryAliases: Record<string, CatalogCategory> = {
    books: 'books',
    book: 'books',
    buku: 'books',
    comic: 'comic',
    comics: 'comic',
    komik: 'comic',
    manga: 'manga',
    science: 'science',
    knowledge: 'science',
    sains: 'science',
    riset: 'science',
  };
  const category: CatalogCategory = categoryAliases[rawCategory] ?? 'books';

  const listSubjects =
    listMeta.subjects ?? listMeta.tags ?? listMeta.keywords ?? [];
  const csvSubjects = (meta.subjects || meta.tags || meta.keywords || '')
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const subjects = Array.from(new Set([...listSubjects, ...csvSubjects])).slice(0, 8);

  const plainParagraph = body
    .replace(/^#+\s+.+$/gm, '')
    .trim()
    .split(/\r?\n\r?\n/)[0]
    ?.replace(/\s+/g, ' ')
    .slice(0, 240);

  return {
    title,
    subtitle: meta.subtitle || meta.edition || '',
    author: meta.author || meta.authors || meta.creator || '',
    category,
    summary: meta.summary || meta.description || meta.abstract || meta.excerpt || plainParagraph || '',
    subjects,
    isbnOrDoi: meta.doi || meta.isbn || meta.identifier || '',
    body,
  };
}

export function isSafeHttpUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return true;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
  return base || `karya-${Date.now().toString(36)}`;
}

export function validateAndBuildSubmission(
  input: Partial<SubmissionInput>,
): ValidationResult<LibraryItem> {
  const errors: Record<string, string> = {};
  const title = (input.title ?? '').replace(/\0/g, '').trim();
  const author = (input.author ?? '').replace(/\0/g, '').trim();
  const summary = (input.summary ?? '').replace(/\0/g, '').trim();
  const contentBody = (input.contentBody ?? '').replace(/\0/g, '').trim();
  const category = input.category;

  if (title.length < 3) {
    errors.title = 'Judul karya minimal 3 karakter.';
  } else if (title.length > 140) {
    errors.title = 'Judul karya maksimal 140 karakter.';
  }

  if (author.length < 2) {
    errors.author = 'Nama penulis atau kreator wajib diisi (minimal 2 karakter).';
  } else if (author.length > 100) {
    errors.author = 'Nama penulis maksimal 100 karakter.';
  }

  const allowedCategories: CatalogCategory[] = ['books', 'comic', 'manga', 'science'];
  if (!category || !allowedCategories.includes(category)) {
    errors.category = 'Pilih sub-aplikasi tujuan yang valid (Books, Comic, Manga, atau Science).';
  }

  if (summary.length < 15) {
    errors.summary = 'Ringkasan karya minimal 15 karakter agar mudah ditemukan pembaca.';
  } else if (summary.length > 600) {
    errors.summary = 'Ringkasan karya maksimal 600 karakter.';
  }

  if (contentBody.length < 20) {
    errors.contentBody = 'Isi naskah, sinopsis panel, atau abstrak minimal 20 karakter.';
  } else if (contentBody.length > 120_000) {
    errors.contentBody = 'Isi naskah maksimal 120.000 karakter.';
  }

  if (input.sourceUrl && !isSafeHttpUrl(input.sourceUrl)) {
    errors.sourceUrl = 'URL sumber harus menggunakan protokol https:// atau http:// yang valid.';
  }

  if (Object.keys(errors).length > 0 || !category) {
    return { ok: false, errors };
  }

  const now = new Date();
  const year = now.getFullYear();
  const slug = slugifyTitle(title);
  const id = `sub-${category.slice(0, 2)}-${slug.slice(0, 24)}-${Math.abs(
    title.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7),
  )
    .toString(36)
    .slice(0, 5)}`;

  const paletteMap: Record<CatalogCategory, { bg: string; accent: string; ink: string }> = {
    books: { bg: '#1E3A8A', accent: '#B45309', ink: '#F8FAFC' },
    comic: { bg: '#9A3412', accent: '#0F766E', ink: '#FFFBEB' },
    manga: { bg: '#18181B', accent: '#71717A', ink: '#FAFAFA' },
    science: { bg: '#14532D', accent: '#0369A1', ink: '#F0FDF4' },
  };

  const defaultFormats: Record<CatalogCategory, string[]> = {
    books: ['EPUB', 'PDF', 'MD'],
    comic: ['WebP/AVIF', 'CBZ', 'PDF'],
    manga: ['RTL Pages', 'Vertical Strip', 'WebP'],
    science: ['PDF', 'CSV', 'BibTeX'],
  };

  const paragraphs = contentBody
    .split(/\r?\n\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const cleanFormats =
    input.formats && input.formats.length > 0
      ? input.formats.map((f) => f.trim()).filter(Boolean).slice(0, 5)
      : defaultFormats[category];

  const cleanSubjects =
    input.subjects && input.subjects.length > 0
      ? input.subjects.map((s) => s.trim()).filter(Boolean).slice(0, 6)
      : ['Kiriman Komunitas', category === 'science' ? 'Riset Terbuka' : 'Literasi Digital'];

  const prefixCode = { books: 'BK', comic: 'CM', manga: 'MG', science: 'SC' }[category];
  const accessionNumber = `VZ-${prefixCode}-${year}-${String(Math.floor(100 + (title.length * 17) % 899))}`;

  const item: LibraryItem = {
    id,
    slug,
    category,
    title,
    subtitle: (input.subtitle ?? '').trim() || `Kiriman Terbuka · ${PORTAL_BRANDS[`${category}.vz.gay`].brandName}`,
    author,
    publisher:
      input.sourceEcosystem === 'vzdesk'
        ? 'VZ Desk Direct Publish'
        : input.sourceEcosystem === 'vzbuilder'
          ? 'VZ Builder / Go-Blog Syndication'
          : 'Kiriman Komunitas VZ Library',
    year,
    language: input.language || 'id',
    formats: cleanFormats,
    subjects: cleanSubjects,
    summary: { id: summary, en: summary },
    readTimeLabel: `${Math.max(3, Math.ceil(contentBody.split(/\s+/).length / 180))} mnt baca`,
    pageCount: Math.max(4, paragraphs.length * 3),
    coverPalette: paletteMap[category],
    isbnOrDoi: (input.isbnOrDoi ?? '').trim() || undefined,
    accessionNumber,
    sourceEcosystem: input.sourceEcosystem || 'direct',
    readingDirection: category === 'manga' ? 'rtl' : 'ltr',
    chapters:
      category === 'books' || category === 'science'
        ? [
            {
              id: `${id}-ch-1`,
              number: 1,
              title: category === 'science' ? '1. Abstrak & Pembahasan' : 'Bab I — Naskah Pembuka',
              readMinutes: Math.max(3, Math.ceil(contentBody.split(/\s+/).length / 180)),
              paragraphs: paragraphs.length > 0 ? paragraphs : [contentBody],
            },
          ]
        : undefined,
    panels:
      category === 'comic' || category === 'manga'
        ? (paragraphs.length > 0 ? paragraphs : [contentBody]).slice(0, 6).map((para, idx) => ({
            pageNumber: idx + 1,
            caption: `Halaman 0${idx + 1}${category === 'manga' ? ' (RTL)' : ''} — ${title}`,
            sceneNotes: para,
            dialogue: [para],
            tone: category === 'manga' ? 'ink' : 'daylight',
          }))
        : undefined,
    createdAt: now.toISOString(),
  };

  return { ok: true, data: item, errors: {} };
}

export function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildVzBuilderEmbedSnippet(options: VzBuilderEmbedOptions): string {
  const { item, mode, theme } = options;
  const safeOrigin = isSafeHttpUrl(options.origin) && options.origin
    ? options.origin.replace(/\/+$/, '')
    : 'https://library.vz.gay';

  const embedUrl = `${safeOrigin}/api/compat/vzbuilder?slug=${encodeURIComponent(item.slug)}&mode=${encodeURIComponent(mode)}&theme=${encodeURIComponent(theme)}`;
  const safeTitle = escapeHtmlAttribute(item.title);
  const safeAuthor = escapeHtmlAttribute(item.author);
  const safeHref = escapeHtmlAttribute(`${safeOrigin}/${item.category}?item=${encodeURIComponent(item.slug)}`);

  if (mode === 'citation') {
    const bibtex = formatCitation(item, 'bibtex');
    return `<!-- VZ Library Citation Widget (Kompatibel VZ Builder / Go-Blog / VZ Desk) -->\n<figure data-vz-library-embed="citation" data-accession="${escapeHtmlAttribute(item.accessionNumber)}">\n  <figcaption>${safeTitle} — ${safeAuthor} (${item.year})</figcaption>\n  <pre><code>${escapeHtmlAttribute(bibtex)}</code></pre>\n  <a href="${safeHref}" rel="noopener noreferrer">Baca di VZ Library</a>\n</figure>`;
  }

  return [
    `<!-- VZ Library Widget · Kompatibel builder.vz.gay, go-blog.vz.gay & business.vz.gay -->`,
    `<section data-vz-library-embed="${escapeHtmlAttribute(mode)}" data-theme="${escapeHtmlAttribute(theme)}" data-feed="${escapeHtmlAttribute(embedUrl)}" style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;font-family:sans-serif;max-width:560px">`,
    `  <p style="margin:0 0 4px;font-size:12px;color:#64748b">${escapeHtmlAttribute(item.accessionNumber)} · ${escapeHtmlAttribute(item.formats.join(' / '))}</p>`,
    `  <h3 style="margin:0 0 6px;font-size:18px">${safeTitle}</h3>`,
    `  <p style="margin:0 0 12px;font-size:14px;color:#475569">${safeAuthor} (${item.year})</p>`,
    `  <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:8px 14px;background:#0f172a;color:#ffffff;border-radius:8px;text-decoration:none;font-size:13px">Buka di VZ Library</a>`,
    `</section>`,
  ].join('\n');
}

export function generateAiCrawlerDocument(
  variant: 'llms' | 'llms-full' | 'llvm' | 'llvm-full',
  items: LibraryItem[] = SEED_LIBRARY_ITEMS,
): string {
  const isFull = variant === 'llms-full' || variant === 'llvm-full';
  const isLlvmAlias = variant === 'llvm' || variant === 'llvm-full';

  const headerLines = [
    `# VZ Library — All-in-One Digital Library Ecosystem (vz.gay)`,
    ``,
    `> Perpustakaan digital lintas format dalam ekosistem vz.gay yang dikelola oleh PT Galeri Langkah Bahagia Yuwana (galbay) di atas Next.js App Router (Edge Runtime) & Cloudflare Workers.`,
    isLlvmAlias
      ? `> Note: Dokumen ini adalah endpoint alias \`/${variant}.txt\` yang disinkronkan dengan spesifikasi \`/llms.txt\` untuk kompatibilitas penuh crawler AI dan agen pengindeksan.`
      : `> Canonical Host: https://library.vz.gay`,
    ``,
    `## Arsitektur Subdomain Multi-Host (1 Monorepo · 1 Cloudflare Worker)`,
    `- [VZ Library Hub — library.vz.gay](https://library.vz.gay/): Portal all-in-one, pencarian lintas format, dan gerbang publikasi karya.`,
    `- [VZ Books — books.vz.gay](https://books.vz.gay/): Katalog & ruang baca buku digital terstruktur (EPUB, PDF, Markdown, .vzdoc).`,
    `- [VZ Comic — comic.vz.gay](https://comic.vz.gay/): Pustaka & pembaca komik digital independen (WebP/AVIF, CBZ, PDF).`,
    `- [VZ Manga — manga.vz.gay](https://manga.vz.gay/): Direktori & pembaca manga digital dengan mode Kanan-ke-Kiri (RTL) dan gulir vertikal.`,
    `- [VZ Science & Knowledge — science.vz.gay](https://science.vz.gay/) (Alias: https://knowledge.vz.gay/): Pusat riset terbuka, pratinjau & ekspor dataset CSV/XLSX, generator sitasi APA/IEEE/MLA/Chicago/BibTeX/RIS, serta Kelas Kepenulisan.`,
    `- [VZ Journal — journal.vz.gay](${VZ_JOURNAL_EXTERNAL.url}): [Coming Soon · Tautan Eksternal] Sistem penerbitan jurnal ilmiah berbasis Open Journal Systems (OJS / PHP) pada repositori & hosting cPanel terpisah.`,
    ``,
    `## Kompatibilitas Ekosistem vz.gay`,
    `- **VZ Desk** (${VZ_ECOSYSTEM_LINKS.desk}): Endpoint \`POST /api/compat/vzdesk\` menerima naskah Markdown + YAML frontmatter, paket dokumen, dan referensi sitasi kompatibel VZ Cite.`,
    `- **VZ Builder / Go-Blog / VZ Business** (${VZ_ECOSYSTEM_LINKS.builder}, ${VZ_ECOSYSTEM_LINKS.goBlog}, ${VZ_ECOSYSTEM_LINKS.business}): Endpoint \`GET /api/compat/vzbuilder\` menyediakan umpan JSON-LD, OEmbed, dan widget sematan aman untuk subdomain \`*.orgz.top\`, \`*.kopi.pw\`, \`*.kaca.blog\`, dan \`*.jajanan.online\`.`,
    `- **VZ Green & VZ Fit & Health** (${VZ_ECOSYSTEM_LINKS.green}, ${VZ_ECOSYSTEM_LINKS.fit}): Kolaborasi dataset terbuka karbon biru mangrove dan indeks ergonomi/kebugaran di VZ Science & Knowledge.`,
    `- **InkFrame Flipbook 3D** (${VZ_ECOSYSTEM_LINKS.inkframeFlipbook}): Penampil Flipbook 3D WebGL (Three.js) terintegrasi sebagai opsi baca tambahan di samping pembaca 2D klasik untuk seluruh buku, komik, manga (RTL), dan monograf sains.`,
    ``,
    `## Endpoint API & Pengindeksan`,
    `- \`GET /api/catalog\`: Katalog JSON terfilter lintas sub-aplikasi (\`?category=books|comic|manga|science&q=...\`).`,
    `- \`POST /api/submissions\`: Pengiriman karya komunitas tervalidasi.`,
    `- \`GET /api/compat/vzdesk\` & \`POST /api/compat/vzdesk\`: Integrasi pengiriman naskah dari VZ Desk.`,
    `- \`GET /api/compat/vzbuilder\`: Umpan katalog & widget sematan untuk VZ Builder / Go-Blog.`,
    `- \`/llms.txt\`, \`/llms-full.txt\`, \`/llvm.txt\`, \`/llvm-full.txt\`, \`/sitemap.xml\`, \`/robots.txt\`.`,
  ];

  if (!isFull) {
    headerLines.push(
      ``,
      `## Ringkasan Koleksi Unggulan (${items.length} Karya Aktif)`,
      ...items.map(
        (it) =>
          `- [${it.title}](https://${it.category}.vz.gay/${it.slug}) (${it.accessionNumber} · ${it.formats.join(', ')}) — ${it.author} (${it.year})`,
      ),
    );
    return headerLines.join('\n');
  }

  headerLines.push(``, `## Katalog Lengkap & Metadata Terstruktur (${items.length} Karya)`);
  for (const it of items) {
    headerLines.push(
      ``,
      `### ${it.title}`,
      `- **Sub-App**: ${it.category.toUpperCase()} (\`https://${it.category}.vz.gay/${it.slug}\`)`,
      `- **Nomor Aksesi**: ${it.accessionNumber}${it.isbnOrDoi ? ` | **ISBN/DOI**: ${it.isbnOrDoi}` : ''}`,
      `- **Penulis / Kreator**: ${it.author} · **Penerbit**: ${it.publisher} (${it.year})`,
      `- **Format**: ${it.formats.join(', ')} · **Subjek**: ${it.subjects.join(', ')}`,
      `- **Ringkasan (ID)**: ${it.summary.id}`,
      `- **Summary (EN)**: ${it.summary.en}`,
      `- **Sitasi APA**: ${formatCitation(it, 'apa')}`,
    );
    if (it.dataset) {
      headerLines.push(
        `- **Dataset Terlampir**: \`${it.dataset.filename}\` (${it.dataset.license}, ${it.dataset.rows.length} baris)`,
      );
    }
  }

  headerLines.push(``, `## Kurikulum Kelas Kepenulisan (VZ Science & Knowledge / VZ Edu)`);
  for (const wc of WRITING_CLASSES) {
    headerLines.push(
      `- **${wc.title.id}** (${wc.duration}, ${wc.level.id}): ${wc.summary.id} | Template VZ Desk: \`${wc.vzDeskTemplate}\``,
    );
  }

  return headerLines.join('\n');
}
