import type { BilingualText, LibrarySubApp, PortalHost } from './types';

export interface PortalBrandMeta {
  host: PortalHost;
  aliases?: string[];
  subApp: LibrarySubApp;
  routePath: string;
  brandName: string;
  shortName: string;
  tagline: BilingualText;
  pageTitle: BilingualText;
  seoDescription: BilingualText;
  canonicalUrl: string;
  schemaType: 'Library' | 'CollectionPage' | 'WebApplication';
  accentHex: string;
  formatsSummary: string;
  keywords: string[];
}

export const VZ_JOURNAL_EXTERNAL = {
  id: 'journal',
  brandName: 'VZ Journal',
  domain: 'journal.vz.gay',
  url: 'https://journal.vz.gay',
  statusLabel: {
    id: 'OJS · Segera Hadir (Tautan Eksternal)',
    en: 'OJS · Coming Soon (External Link)',
  },
  description: {
    id: 'Sistem penerbitan jurnal ilmiah akses terbuka berbasis Open Journal Systems (OJS / PHP) yang dikelola pada repositori & hosting cPanel terpisah.',
    en: 'Open-access peer-reviewed academic journal publishing powered by Open Journal Systems (OJS / PHP) on a separate cPanel repository.',
  },
} as const;

export const VZ_ECOSYSTEM_LINKS = {
  portal: 'https://vz.gay',
  desk: 'https://desk.vz.gay',
  builder: 'https://builder.vz.gay',
  goBlog: 'https://go-blog.vz.gay',
  business: 'https://business.vz.gay',
  edu: 'https://edu.vz.gay',
  green: 'https://green.vz.gay',
  fit: 'https://fit.vz.gay',
  convert: 'https://convert.vz.gay',
  links: 'https://links.vz.gay',
  shortlink: 'https://imy.li',
  search: 'https://search.vz.gay',
  games: 'https://games.vz.gay',
  inkframeFlipbook: 'https://inkframeflipbook.game.vz.gay',
  support: 'https://support.vz.gay',
  accounts: 'https://accounts.vz.gay',
  myAccount: 'https://myaccount.vz.gay',
} as const;

export const PORTAL_BRANDS: Record<PortalHost, PortalBrandMeta> = {
  'library.vz.gay': {
    host: 'library.vz.gay',
    subApp: 'hub',
    routePath: '/',
    brandName: 'VZ Library',
    shortName: 'Library',
    tagline: {
      id: 'Perpustakaan Digital All-in-One Lintas Format Ekosistem vz.gay',
      en: 'All-in-One Multi-Format Digital Library for the vz.gay Ecosystem',
    },
    pageTitle: {
      id: 'VZ Library — Perpustakaan Digital All-in-One (Books, Comic, Manga & Science)',
      en: 'VZ Library — All-in-One Digital Library (Books, Comic, Manga & Science)',
    },
    seoDescription: {
      id: 'Portal utama VZ Library (library.vz.gay) yang menghimpun VZ Books, VZ Comic, VZ Manga, VZ Science & Knowledge, dataset riset, serta tautan VZ Journal (OJS) terintegrasi dengan VZ Desk dan VZ Builder.',
      en: 'Unified VZ Library hub (library.vz.gay) bringing together VZ Books, VZ Comic, VZ Manga, VZ Science & Knowledge, research datasets, and VZ Journal (OJS) links with VZ Desk and VZ Builder compatibility.',
    },
    canonicalUrl: 'https://library.vz.gay/',
    schemaType: 'Library',
    accentHex: '#1D4ED8',
    formatsSummary: 'EPUB · PDF · CBZ · WebP/AVIF · MD · CSV/XLSX · BibTeX',
    keywords: ['VZ Library', 'library.vz.gay', 'VZ Books', 'VZ Comic', 'VZ Manga', 'VZ Science', 'vz.gay'],
  },
  'books.vz.gay': {
    host: 'books.vz.gay',
    subApp: 'books',
    routePath: '/books',
    brandName: 'VZ Books',
    shortName: 'Books',
    tagline: {
      id: 'Katalog, Resensi & Ruang Baca Buku Digital (EPUB, PDF, Markdown)',
      en: 'Digital Books Catalog, Reviews & Reading Room (EPUB, PDF, Markdown)',
    },
    pageTitle: {
      id: 'VZ Books — Katalog & Ruang Baca Buku Digital · VZ Library',
      en: 'VZ Books — Digital Books Catalog & Reader · VZ Library',
    },
    seoDescription: {
      id: 'Ruang baca buku digital terstruktur di books.vz.gay untuk monograf, sastra, dan referensi akademik dengan dukungan EPUB, PDF, serta impor naskah VZ Desk.',
      en: 'Structured digital reading room at books.vz.gay for monographs, literature, and academic reference supporting EPUB, PDF, and direct VZ Desk manuscript imports.',
    },
    canonicalUrl: 'https://books.vz.gay/',
    schemaType: 'CollectionPage',
    accentHex: '#1E3A8A',
    formatsSummary: 'EPUB · PDF · Markdown · .vzdoc',
    keywords: ['VZ Books', 'books.vz.gay', 'buku digital', 'EPUB reader', 'VZ Library'],
  },
  'comic.vz.gay': {
    host: 'comic.vz.gay',
    subApp: 'comic',
    routePath: '/comic',
    brandName: 'VZ Comic',
    shortName: 'Comic',
    tagline: {
      id: 'Pustaka Komik Digital & Seri Grafis Independen (WebP/AVIF, CBZ, PDF)',
      en: 'Independent Digital Comics & Graphic Series Hub (WebP/AVIF, CBZ, PDF)',
    },
    pageTitle: {
      id: 'VZ Comic — Pustaka & Pembaca Komik Digital · VZ Library',
      en: 'VZ Comic — Digital Comics Hub & Reader · VZ Library',
    },
    seoDescription: {
      id: 'Ruang baca komik digital independen dan novel grafis di comic.vz.gay dengan mode halaman tunggal, bentang ganda, gulir vertikal, serta arsip CBZ/PDF.',
      en: 'Independent digital comics and graphic series reader at comic.vz.gay with single-page, spread, vertical strip modes, and CBZ/PDF archive metadata.',
    },
    canonicalUrl: 'https://comic.vz.gay/',
    schemaType: 'CollectionPage',
    accentHex: '#B45309',
    formatsSummary: 'WebP/AVIF · CBZ · PDF',
    keywords: ['VZ Comic', 'comic.vz.gay', 'komik digital', 'CBZ reader', 'VZ Library'],
  },
  'manga.vz.gay': {
    host: 'manga.vz.gay',
    subApp: 'manga',
    routePath: '/manga',
    brandName: 'VZ Manga',
    shortName: 'Manga',
    tagline: {
      id: 'Pustaka Manga Digital dengan Navigasi Kanan-ke-Kiri (RTL) & Gulir Vertikal',
      en: 'Digital Manga Library with Right-to-Left (RTL) & Vertical Scroll Modes',
    },
    pageTitle: {
      id: 'VZ Manga — Direktori & Pembaca Manga Digital · VZ Library',
      en: 'VZ Manga — Digital Manga Catalog & Reader · VZ Library',
    },
    seoDescription: {
      id: 'Direktori dan pembaca manga digital responsif di manga.vz.gay yang mendukung mode baca Kanan-ke-Kiri (RTL) autentik dan mode gulir vertikal lintas perangkat.',
      en: 'Responsive digital manga catalog and reader at manga.vz.gay supporting authentic Right-to-Left (RTL) page navigation and vertical scroll across desktop and mobile.',
    },
    canonicalUrl: 'https://manga.vz.gay/',
    schemaType: 'CollectionPage',
    accentHex: '#18181B',
    formatsSummary: 'RTL Pages · Vertical Strip · CBZ · WebP',
    keywords: ['VZ Manga', 'manga.vz.gay', 'pembaca manga RTL', 'manga digital', 'VZ Library'],
  },
  'science.vz.gay': {
    host: 'science.vz.gay',
    aliases: ['knowledge.vz.gay'],
    subApp: 'science',
    routePath: '/science',
    brandName: 'VZ Science & Knowledge',
    shortName: 'Science',
    tagline: {
      id: 'Pusat Pengetahuan Terbuka, Dataset Riset, Sitasi & Kelas Kepenulisan',
      en: 'Open Knowledge Hub, Research Datasets, Citations & Writing Classes',
    },
    pageTitle: {
      id: 'VZ Science & Knowledge — Riset, Dataset & Kelas Kepenulisan · VZ Library',
      en: 'VZ Science & Knowledge — Research, Datasets & Writing Classes · VZ Library',
    },
    seoDescription: {
      id: 'Pusat pengetahuan dan sains terbuka di science.vz.gay (alias knowledge.vz.gay) dengan arsip riset, pratinjau dataset CSV/XLSX, generator sitasi APA/IEEE/BibTeX, dan kelas kepenulisan.',
      en: 'Open science and knowledge center at science.vz.gay (alias knowledge.vz.gay) featuring research papers, CSV/XLSX dataset inspection, APA/IEEE/BibTeX citation export, and writing classes.',
    },
    canonicalUrl: 'https://science.vz.gay/',
    schemaType: 'CollectionPage',
    accentHex: '#14532D',
    formatsSummary: 'PDF · CSV/XLSX · BibTeX · RIS · DOI · MD',
    keywords: ['VZ Science', 'science.vz.gay', 'knowledge.vz.gay', 'open datasets', 'BibTeX', 'VZ Edu'],
  },
  'knowledge.vz.gay': {
    host: 'knowledge.vz.gay',
    subApp: 'science',
    routePath: '/science',
    brandName: 'VZ Science & Knowledge',
    shortName: 'Knowledge',
    tagline: {
      id: 'Pusat Pengetahuan Terbuka, Ensiklopedia, Dataset & Kelas Kepenulisan',
      en: 'Open Knowledge Hub, Encyclopedia, Datasets & Writing Classes',
    },
    pageTitle: {
      id: 'VZ Science & Knowledge (knowledge.vz.gay) · VZ Library',
      en: 'VZ Science & Knowledge (knowledge.vz.gay) · VZ Library',
    },
    seoDescription: {
      id: 'Alias resmi knowledge.vz.gay menuju pusat sains terbuka, ensiklopedia, dataset CSV/XLSX, dan kelas kepenulisan ekosistem VZ Library & VZ Edu.',
      en: 'Official knowledge.vz.gay alias for the open science, encyclopedia, CSV/XLSX datasets, and writing classes center within VZ Library & VZ Edu.',
    },
    canonicalUrl: 'https://science.vz.gay/',
    schemaType: 'CollectionPage',
    accentHex: '#14532D',
    formatsSummary: 'PDF · CSV/XLSX · BibTeX · RIS · DOI · MD',
    keywords: ['knowledge.vz.gay', 'VZ Science & Knowledge', 'VZ Edu', 'VZ Library'],
  },
};

export const PRIMARY_PORTAL_HOSTS: PortalHost[] = [
  'library.vz.gay',
  'books.vz.gay',
  'comic.vz.gay',
  'manga.vz.gay',
  'science.vz.gay',
];

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return 'library.vz.gay';
  const first = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.replace(/:\d+$/, '').replace(/^www\./, '') || 'library.vz.gay';
}

export function resolveLibraryHost(rawHost: string | null | undefined): PortalBrandMeta {
  const host = normalizeHostname(rawHost);
  if (host === 'books.vz.gay' || host.startsWith('books.')) {
    return PORTAL_BRANDS['books.vz.gay'];
  }
  if (host === 'comic.vz.gay' || host === 'comics.vz.gay' || host.startsWith('comic.')) {
    return PORTAL_BRANDS['comic.vz.gay'];
  }
  if (host === 'manga.vz.gay' || host.startsWith('manga.')) {
    return PORTAL_BRANDS['manga.vz.gay'];
  }
  if (host === 'knowledge.vz.gay' || host.startsWith('knowledge.')) {
    return PORTAL_BRANDS['knowledge.vz.gay'];
  }
  if (host === 'science.vz.gay' || host.startsWith('science.')) {
    return PORTAL_BRANDS['science.vz.gay'];
  }
  return PORTAL_BRANDS['library.vz.gay'];
}

export function getPortalBySubApp(subApp: LibrarySubApp): PortalBrandMeta {
  switch (subApp) {
    case 'books':
      return PORTAL_BRANDS['books.vz.gay'];
    case 'comic':
      return PORTAL_BRANDS['comic.vz.gay'];
    case 'manga':
      return PORTAL_BRANDS['manga.vz.gay'];
    case 'science':
      return PORTAL_BRANDS['science.vz.gay'];
    case 'hub':
    default:
      return PORTAL_BRANDS['library.vz.gay'];
  }
}

export function getRewritePathForHost(rawHost: string | null | undefined, pathname: string): string | null {
  const host = normalizeHostname(rawHost);
  if (pathname !== '/') return null;
  if (host === 'books.vz.gay') return '/books';
  if (host === 'comic.vz.gay' || host === 'comics.vz.gay') return '/comic';
  if (host === 'manga.vz.gay') return '/manga';
  if (host === 'science.vz.gay' || host === 'knowledge.vz.gay') return '/science';
  return null;
}

const PRODUCTION_VZ_LIBRARY_HOSTS = new Set<string>([
  'library.vz.gay',
  'books.vz.gay',
  'comic.vz.gay',
  'comics.vz.gay',
  'manga.vz.gay',
  'science.vz.gay',
  'knowledge.vz.gay',
]);

/**
 * Returns true when the raw incoming hostname is one of the live production
 * multi-host VZ Library domains (as opposed to localhost or preview URLs).
 */
export function isProductionVzLibraryHost(rawHost: string | null | undefined): boolean {
  if (!rawHost) return false;
  const first = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
  const cleaned = first.replace(/:\d+$/, '').replace(/^www\./, '');
  return PRODUCTION_VZ_LIBRARY_HOSTS.has(cleaned);
}

export interface ResolvedSubAppLink {
  href: string;
  crossOrigin: boolean;
}

/**
 * Resolves navigation links between VZ Library hub and sub-applications.
 * - On live multi-host production subdomains (e.g. `knowledge.vz.gay`, `books.vz.gay`),
 *   navigating to another sub-app or back to the hub returns a canonical cross-subdomain
 *   HTTPS URL (`https://library.vz.gay/`, `https://books.vz.gay/`, etc.) so relative `/`
 *   never loops back into the current subdomain rewrite.
 * - On single-host local dev or preview environments, returns relative App Router paths.
 */
export function resolveSubAppHref(
  targetSubApp: LibrarySubApp,
  options: {
    currentHost: PortalHost;
    isMultiHostDomain: boolean;
  },
): ResolvedSubAppLink {
  const targetBrand = getPortalBySubApp(targetSubApp);

  if (!options.isMultiHostDomain) {
    return {
      href: targetBrand.routePath,
      crossOrigin: false,
    };
  }

  const currentBrand = PORTAL_BRANDS[options.currentHost];
  const isSameSubAppHost = currentBrand?.subApp === targetSubApp;

  if (isSameSubAppHost) {
    return {
      href: '/',
      crossOrigin: false,
    };
  }

  return {
    href: targetBrand.canonicalUrl,
    crossOrigin: true,
  };
}
