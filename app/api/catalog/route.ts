import { NextRequest, NextResponse } from 'next/server';
import { filterCatalogItems } from '@/lib/libraryEngine';
import { getAllCatalogItems } from '@/lib/submissionStore';
import type { CatalogCategory } from '@/lib/types';

export const runtime = 'edge';

const VALID_CATEGORIES = new Set<string>(['all', 'books', 'comic', 'manga', 'science']);

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawCategory = (searchParams.get('category') || 'all').toLowerCase();
  const category = (VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'all') as
    | 'all'
    | CatalogCategory;
  const query = (searchParams.get('q') || '').slice(0, 120);
  const format = (searchParams.get('format') || 'all').slice(0, 32);

  const allItems = getAllCatalogItems();
  const items = filterCatalogItems(allItems, { category, query, format });

  return NextResponse.json(
    {
      ok: true,
      service: 'vz-library',
      total: items.length,
      items,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    },
  );
}
