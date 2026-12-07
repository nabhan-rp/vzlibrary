import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { LibraryProvider } from '@/components/LibraryProvider';
import {
  isProductionVzLibraryHost,
  resolveLibraryHost,
  VZ_ECOSYSTEM_LINKS,
  VZ_JOURNAL_EXTERNAL,
} from '@/lib/hostRouter';
import { getAllCatalogItems } from '@/lib/submissionStore';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

async function resolveRequestHostContext() {
  const headerList = await headers();
  const rawIncomingHost =
    headerList.get('x-vz-original-host') ||
    headerList.get('x-original-host') ||
    headerList.get('x-forwarded-host') ||
    headerList.get('host') ||
    '';
  const hostHeader =
    headerList.get('x-vz-portal-host') ||
    rawIncomingHost ||
    'library.vz.gay';
  return {
    brand: resolveLibraryHost(hostHeader),
    isMultiHostDomain: isProductionVzLibraryHost(rawIncomingHost),
  };
}

async function resolveActiveBrand() {
  const { brand } = await resolveRequestHostContext();
  return brand;
}

export async function generateViewport(): Promise<Viewport> {
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: '#FAFAFA' },
      { media: '(prefers-color-scheme: dark)', color: '#0B0D11' },
    ],
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await resolveActiveBrand();
  const appUrl = process.env.APP_URL || brand.canonicalUrl;

  return {
    metadataBase: new URL(appUrl.startsWith('http') ? appUrl : brand.canonicalUrl),
    title: brand.pageTitle.id,
    description: brand.seoDescription.id,
    applicationName: brand.brandName,
    keywords: brand.keywords,
    authors: [{ name: 'PT Galeri Langkah Bahagia Yuwana (galbay)', url: VZ_ECOSYSTEM_LINKS.portal }],
    alternates: {
      canonical: brand.canonicalUrl,
    },
    openGraph: {
      title: brand.pageTitle.id,
      description: brand.seoDescription.id,
      siteName: `${brand.brandName} · vz.gay`,
      type: 'website',
      locale: 'id_ID',
      alternateLocale: 'en_US',
      url: brand.canonicalUrl,
      images: [
        {
          url: '/images/vz_library_hero_1796632380406.jpg',
          width: 1408,
          height: 768,
          alt: `${brand.brandName} — ${brand.tagline.id}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: brand.pageTitle.id,
      description: brand.seoDescription.id,
      images: ['/images/vz_library_hero_1796632380406.jpg'],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { brand, isMultiHostDomain } = await resolveRequestHostContext();
  const initialItems = getAllCatalogItems();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: brand.brandName,
    alternateName: ['VZ Library', 'VZ Books', 'VZ Comic', 'VZ Manga', 'VZ Science & Knowledge'],
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'All',
    url: brand.canonicalUrl,
    description: brand.seoDescription.id,
    publisher: {
      '@type': 'Organization',
      name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
      url: VZ_ECOSYSTEM_LINKS.portal,
    },
    sameAs: [
      'https://library.vz.gay',
      'https://books.vz.gay',
      'https://comic.vz.gay',
      'https://manga.vz.gay',
      'https://science.vz.gay',
      'https://knowledge.vz.gay',
      VZ_JOURNAL_EXTERNAL.url,
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'IDR',
    },
  };

  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('vz_library_theme')||'light';var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(s==='dark'||(s==='system'&&d)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className="min-h-screen bg-[#FAFAFA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100 antialiased selection:bg-blue-700 selection:text-white"
        suppressHydrationWarning
      >
        <LibraryProvider
          initialItems={initialItems}
          initialHost={brand.host}
          initialIsMultiHost={isMultiHostDomain}
        >
          {children}
        </LibraryProvider>
      </body>
    </html>
  );
}
