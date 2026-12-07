import { NextRequest, NextResponse } from 'next/server';
import { buildVzBuilderEmbedSnippet, formatCitation } from '@/lib/libraryEngine';
import { findCatalogItemBySlug, getAllCatalogItems } from '@/lib/submissionStore';

export const runtime = 'edge';

const ALLOWED_BUILDER_SUFFIXES = [
  '.vz.gay',
  '.orgz.top',
  '.kopi.pw',
  '.kaca.blog',
  '.jajanan.online',
];

function isAllowedBuilderOrigin(origin: string | null): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_BUILDER_SUFFIXES.some((suffix) => parsed.hostname.endsWith(suffix));
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600',
    Vary: 'Origin',
  };
  if (origin && isAllowedBuilderOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  const { searchParams } = new URL(req.url);
  const slug = (searchParams.get('slug') || '').trim();
  const modeParam = searchParams.get('mode');
  const themeParam = searchParams.get('theme');

  const mode =
    modeParam === 'reader' || modeParam === 'citation' ? modeParam : 'card';
  const theme =
    themeParam === 'light' || themeParam === 'dark' ? themeParam : 'auto';

  if (slug) {
    const item = findCatalogItemBySlug(slug);
    if (!item) {
      return NextResponse.json(
        { ok: false, error: 'Karya tidak ditemukan di katalog VZ Library.' },
        { status: 404, headers },
      );
    }

    const html = buildVzBuilderEmbedSnippet({
      item,
      mode,
      theme,
      origin: 'https://library.vz.gay',
    });

    return NextResponse.json(
      {
        ok: true,
        type: 'rich',
        version: '1.0',
        provider_name: 'VZ Library',
        provider_url: 'https://library.vz.gay',
        title: item.title,
        author_name: item.author,
        accessionNumber: item.accessionNumber,
        canonicalUrl: `https://${item.category}.vz.gay/${item.slug}`,
        citationApa: formatCitation(item, 'apa'),
        citationBibtex: formatCitation(item, 'bibtex'),
        html,
      },
      { headers },
    );
  }

  const allItems = getAllCatalogItems();
  return NextResponse.json(
    {
      ok: true,
      provider: 'VZ Library',
      compatibleHosts: ['builder.vz.gay', 'go-blog.vz.gay', 'business.vz.gay', '*.orgz.top', '*.kopi.pw', '*.kaca.blog', '*.jajanan.online'],
      count: allItems.length,
      items: allItems.map((it) => ({
        id: it.id,
        slug: it.slug,
        category: it.category,
        title: it.title,
        author: it.author,
        year: it.year,
        accessionNumber: it.accessionNumber,
        formats: it.formats,
        canonicalUrl: `https://${it.category}.vz.gay/${it.slug}`,
        embedApiUrl: `https://library.vz.gay/api/compat/vzbuilder?slug=${encodeURIComponent(it.slug)}`,
      })),
    },
    { headers },
  );
}
