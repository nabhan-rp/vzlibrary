import { formatCitation } from './libraryEngine';
import type { BilingualText, Lang, LibraryItem } from './types';

export type FlipbookPageKind =
  | 'cover'
  | 'colophon'
  | 'chapter'
  | 'panel'
  | 'dataset'
  | 'back-cover';

export type FlipbookTransitionPreset =
  | 'curl-classic'
  | 'slide-snap'
  | 'fade-cinematic'
  | 'zoom-focus';

export type FlipbookSoundPreset =
  | 'paper-crisp'
  | 'wood-tap'
  | 'chime-soft'
  | 'silent';

export type FlipbookBindingTheme =
  | 'archival-linen'
  | 'midnight-cloth'
  | 'forest-monograph'
  | 'terracotta-folio';

export interface FlipbookBindingConfig {
  id: FlipbookBindingTheme;
  label: BilingualText;
  coverHex: string;
  spineHex: string;
  paperHex: string;
  paperInkHex: string;
  mutedInkHex: string;
  accentHex: string;
  brassHex: string;
}

export const FLIPBOOK_BINDING_THEMES: Record<
  FlipbookBindingTheme,
  FlipbookBindingConfig
> = {
  'archival-linen': {
    id: 'archival-linen',
    label: { id: 'Linen Arsip', en: 'Archival Linen' },
    coverHex: '#1E293B',
    spineHex: '#0F172A',
    paperHex: '#FAF7F0',
    paperInkHex: '#1C1917',
    mutedInkHex: '#57534E',
    accentHex: '#1D4ED8',
    brassHex: '#C9A24D',
  },
  'midnight-cloth': {
    id: 'midnight-cloth',
    label: { id: 'Kain Malam', en: 'Midnight Cloth' },
    coverHex: '#171923',
    spineHex: '#0B0D13',
    paperHex: '#F3F4F6',
    paperInkHex: '#111827',
    mutedInkHex: '#4B5563',
    accentHex: '#3B82F6',
    brassHex: '#D4B26A',
  },
  'forest-monograph': {
    id: 'forest-monograph',
    label: { id: 'Monograf Rimba', en: 'Forest Monograph' },
    coverHex: '#14382A',
    spineHex: '#0C241B',
    paperHex: '#F6F3E8',
    paperInkHex: '#1C241E',
    mutedInkHex: '#4B5E52',
    accentHex: '#15803D',
    brassHex: '#C59B43',
  },
  'terracotta-folio': {
    id: 'terracotta-folio',
    label: { id: 'Folio Terakota', en: 'Terracotta Folio' },
    coverHex: '#6B2D21',
    spineHex: '#4A1D15',
    paperHex: '#FBF5EC',
    paperInkHex: '#2A1B16',
    mutedInkHex: '#6E5046',
    accentHex: '#B45309',
    brassHex: '#D1A654',
  },
};

export interface FlipbookPage {
  index: number;
  kind: FlipbookPageKind;
  heading: string;
  subheading?: string;
  bodyLines: string[];
  dialogue?: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
  footerLabel: string;
  imageUrl?: string;
  tone?: 'daylight' | 'dusk' | 'ink' | 'parchment';
  accessionNumber: string;
  pageNumberLabel: string;
}

export interface FlipbookSpreadPair {
  spreadIndex: number;
  totalSpreads: number;
  leftPage: FlipbookPage | null;
  rightPage: FlipbookPage | null;
}

function chunkParagraphs(paragraphs: string[], maxChars = 640): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    if (current.length > 0 && (currentLen + trimmed.length > maxChars || current.length >= 3)) {
      chunks.push(current);
      current = [trimmed];
      currentLen = trimmed.length;
    } else {
      current.push(trimmed);
      currentLen += trimmed.length;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.length > 0 ? chunks : [[]];
}

export function getDefaultBindingForItem(item: LibraryItem): FlipbookBindingTheme {
  switch (item.category) {
    case 'science':
      return 'forest-monograph';
    case 'comic':
      return 'terracotta-folio';
    case 'manga':
      return 'midnight-cloth';
    case 'books':
    default:
      return 'archival-linen';
  }
}

export function buildFlipbookPages(item: LibraryItem, lang: Lang): FlipbookPage[] {
  const pages: FlipbookPage[] = [];
  const categoryLabel =
    item.category === 'books'
      ? 'VZ Books'
      : item.category === 'comic'
        ? 'VZ Comic'
        : item.category === 'manga'
          ? 'VZ Manga'
          : 'VZ Science & Knowledge';

  // Page 1: Cover
  pages.push({
    index: 0,
    kind: 'cover',
    heading: item.title,
    subheading: item.subtitle,
    bodyLines: [
      `${item.author} · ${item.year}`,
      `${item.publisher}`,
      `${item.formats.join(' · ')}`,
    ],
    footerLabel: `${categoryLabel} · ${item.accessionNumber}`,
    imageUrl: item.coverImage,
    tone: item.category === 'manga' ? 'ink' : 'parchment',
    accessionNumber: item.accessionNumber,
    pageNumberLabel: lang === 'id' ? 'SAMPUL' : 'COVER',
  });

  // Page 2: Archival Colophon & Catalog Metadata
  pages.push({
    index: 1,
    kind: 'colophon',
    heading: lang === 'id' ? 'Kartu Katalog & Kolofon' : 'Catalog Card & Colophon',
    subheading: item.title,
    bodyLines: [
      item.summary[lang],
      `${lang === 'id' ? 'Penulis / Kreator' : 'Author / Creator'}: ${item.author}`,
      `${lang === 'id' ? 'Penerbit' : 'Publisher'}: ${item.publisher} (${item.year})`,
      `${lang === 'id' ? 'Nomor Akses' : 'Accession'}: ${item.accessionNumber}${item.isbnOrDoi ? ` · ${item.isbnOrDoi}` : ''}`,
      `${lang === 'id' ? 'Subjek' : 'Subjects'}: ${item.subjects.join(', ')}`,
      `${lang === 'id' ? 'Arah Baca' : 'Reading Direction'}: ${item.readingDirection === 'rtl' || item.category === 'manga' ? 'RTL (Kanan → Kiri)' : 'LTR (Kiri → Kanan)'}`,
    ],
    footerLabel: 'VZ Library · InkFrame 3D Edition',
    accessionNumber: item.accessionNumber,
    pageNumberLabel: 'ii',
  });

  // Content Pages: Panels (Comic/Manga) OR Chapters (Books/Science)
  if ((item.category === 'comic' || item.category === 'manga') && item.panels && item.panels.length > 0) {
    for (const panel of item.panels) {
      pages.push({
        index: pages.length,
        kind: 'panel',
        heading: panel.caption,
        subheading: `${categoryLabel} · ${lang === 'id' ? 'Pelat' : 'Plate'} ${String(panel.pageNumber).padStart(2, '0')}`,
        bodyLines: [panel.sceneNotes],
        dialogue: panel.dialogue,
        footerLabel: `${item.title} · ${item.accessionNumber}`,
        imageUrl: panel.imageUrl,
        tone: panel.tone,
        accessionNumber: item.accessionNumber,
        pageNumberLabel: String(panel.pageNumber).padStart(2, '0'),
      });
    }
  } else if (item.chapters && item.chapters.length > 0) {
    let runningPage = 1;
    for (const chapter of item.chapters) {
      const chunks = chunkParagraphs(chapter.paragraphs);
      chunks.forEach((chunk, chunkIdx) => {
        pages.push({
          index: pages.length,
          kind: 'chapter',
          heading: chapter.title,
          subheading:
            chunkIdx === 0
              ? `${lang === 'id' ? 'Bab' : 'Chapter'} ${chapter.number} · ${chapter.readMinutes} ${lang === 'id' ? 'mnt baca' : 'min read'}`
              : `${lang === 'id' ? 'Lanjutan Bab' : 'Continued · Chapter'} ${chapter.number}`,
          bodyLines: chunk,
          footerLabel: item.title,
          accessionNumber: item.accessionNumber,
          pageNumberLabel: String(runningPage),
        });
        runningPage += 1;
      });
    }
  } else {
    pages.push({
      index: pages.length,
      kind: 'chapter',
      heading: item.title,
      subheading: `${item.author} · ${item.year}`,
      bodyLines: [item.summary[lang]],
      footerLabel: categoryLabel,
      accessionNumber: item.accessionNumber,
      pageNumberLabel: '1',
    });
  }

  // Optional Dataset Appendix for VZ Science items
  if (item.dataset) {
    const ds = item.dataset;
    pages.push({
      index: pages.length,
      kind: 'dataset',
      heading: lang === 'id' ? 'Lampiran Dataset Terbuka' : 'Open Dataset Appendix',
      subheading: `${ds.filename} · ${ds.license}`,
      bodyLines: [
        lang === 'id'
          ? `Cuplikan tabel data ilmiah terverifikasi (diperbarui ${ds.updatedAt}). Unduh berkas CSV lengkap pada laman VZ Science & Knowledge.`
          : `Verified research dataset snapshot (updated ${ds.updatedAt}). Download full CSV on the VZ Science & Knowledge page.`,
      ],
      tableHeaders: ds.columns.slice(0, 4).map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label)),
      tableRows: ds.rows.slice(0, 5).map((row) =>
        ds.columns.slice(0, 4).map((col) => String(row[col.key] ?? '—')),
      ),
      footerLabel: 'VZ Science & Knowledge · Open Data',
      accessionNumber: item.accessionNumber,
      pageNumberLabel: 'DATA',
    });
  }

  // Ensure an odd number before appending the final back-cover so total pages is always even
  if (pages.length % 2 === 0) {
    pages.push({
      index: pages.length,
      kind: 'colophon',
      heading: lang === 'id' ? 'Catatan Arsip & Ekosistem' : 'Archival Notes & Ecosystem',
      subheading: `${categoryLabel} · vz.gay`,
      bodyLines: [
        lang === 'id'
          ? 'Karya ini tersedia dalam mode Pembaca Klasik 2D maupun Penampil Flipbook 3D yang terinspirasi dari InkFrame Flipbook 3D.'
          : 'This title is readable in both the Classic 2D Reader and the 3D Flipbook Studio inspired by InkFrame Flipbook 3D.',
        lang === 'id'
          ? 'Kompatibel penuh dengan kiriman naskah VZ Desk, sematan VZ Builder, dan pengindeksan crawler AI (/llms.txt).'
          : 'Fully compatible with VZ Desk manuscript intake, VZ Builder embeds, and AI crawler indexes (/llms.txt).',
      ],
      footerLabel: 'library.vz.gay',
      accessionNumber: item.accessionNumber,
      pageNumberLabel: lang === 'id' ? 'CATATAN' : 'NOTES',
    });
  }

  // Final Page: Back Cover & Citation
  pages.push({
    index: pages.length,
    kind: 'back-cover',
    heading: lang === 'id' ? 'Sampul Belakang & Sitasi' : 'Back Cover & Citation',
    subheading: item.accessionNumber,
    bodyLines: [
      formatCitation(item, 'apa'),
      `${lang === 'id' ? 'Diterbitkan di' : 'Hosted on'}: https://library.vz.gay · PT Galeri Langkah Bahagia Yuwana (galbay)`,
    ],
    footerLabel: 'END · VZ LIBRARY',
    accessionNumber: item.accessionNumber,
    pageNumberLabel: lang === 'id' ? 'AKHIR' : 'END',
  });

  return pages.map((p, idx) => ({ ...p, index: idx }));
}

export function getSpreadPair(
  pages: FlipbookPage[],
  spreadIndex: number,
  rtl: boolean,
): FlipbookSpreadPair {
  const totalSpreads = Math.max(1, Math.ceil(pages.length / 2));
  const clamped = Math.max(0, Math.min(totalSpreads - 1, spreadIndex));
  const firstPage = pages[clamped * 2] ?? null;
  const secondPage = pages[clamped * 2 + 1] ?? null;

  if (rtl) {
    // Authentic RTL tankōbon spread: earlier page sits on the right, next page on the left
    return {
      spreadIndex: clamped,
      totalSpreads,
      leftPage: secondPage,
      rightPage: firstPage,
    };
  }

  return {
    spreadIndex: clamped,
    totalSpreads,
    leftPage: firstPage,
    rightPage: secondPage,
  };
}

/**
 * Pure vertex deformation math for the spine-pivoted turning page mesh.
 * u in [0, 1] runs from spine (0) to outer fore-edge (1).
 * v in [-0.5, 0.5] runs bottom-to-top along the page height.
 * progress in [0, 1] is the normalized flip transition.
 */
export function computePageCurlVertex(
  u: number,
  v: number,
  pageW: number,
  pageH: number,
  progress: number,
  direction: 1 | -1,
  preset: FlipbookTransitionPreset,
): { x: number; y: number; z: number } {
  const t = Math.max(0, Math.min(1, progress));
  // Smooth cubic ease-in-out
  const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const bell = Math.sin(eased * Math.PI);

  // direction === 1: turning right page -> left page (angle 0 -> PI)
  // direction === -1: turning left page -> right page (angle PI -> 0)
  const baseAngle = direction === 1 ? eased * Math.PI : (1 - eased) * Math.PI;

  let curlAmp = 0.34;
  let liftAmp = 0.24;
  let twistAmp = 0.14;

  if (preset === 'slide-snap') {
    curlAmp = 0.08;
    liftAmp = 0.12;
    twistAmp = 0.03;
  } else if (preset === 'fade-cinematic') {
    curlAmp = 0.22;
    liftAmp = 0.32;
    twistAmp = 0.08;
  } else if (preset === 'zoom-focus') {
    curlAmp = 0.42;
    liftAmp = 0.28;
    twistAmp = 0.18;
  }

  // Slight phase lag toward the outer edge (u -> 1) and top/bottom corners for realistic paper curl
  const edgeLag = bell * curlAmp * Math.pow(u, 1.35) * (direction === 1 ? -1 : 1);
  const cornerWave = bell * twistAmp * u * v;
  const theta = Math.max(0, Math.min(Math.PI, baseAngle + edgeLag + cornerWave));

  const radius = u * pageW;
  const x = Math.cos(theta) * radius;
  const y = Math.sin(theta) * radius + bell * liftAmp * Math.sin(u * Math.PI);
  const z = -v * pageH;

  return { x, y, z };
}

export function calculateReadingXp(
  visitedSpreadIndices: number[],
  totalSpreads: number,
): { xp: number; progressPct: number; completed: boolean } {
  const safeTotal = Math.max(1, totalSpreads);
  const unique = new Set(
    visitedSpreadIndices.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < safeTotal),
  );
  const completed = unique.size >= safeTotal;
  const progressPct = Math.round((unique.size / safeTotal) * 100);
  const xp = unique.size * 15 + (completed ? 40 : 0);
  return { xp, progressPct, completed };
}
