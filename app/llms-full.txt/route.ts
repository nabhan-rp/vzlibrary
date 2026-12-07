import { NextResponse } from 'next/server';
import { generateAiCrawlerDocument } from '@/lib/libraryEngine';
import { getAllCatalogItems } from '@/lib/submissionStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const body = generateAiCrawlerDocument('llms-full', getAllCatalogItems());
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}
