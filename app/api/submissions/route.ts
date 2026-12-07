import { NextRequest, NextResponse } from 'next/server';
import { validateAndBuildSubmission } from '@/lib/libraryEngine';
import { addSubmittedItem, getAllCatalogItems } from '@/lib/submissionStore';
import type { SubmissionInput } from '@/lib/types';

export const runtime = 'edge';

export async function GET() {
  const items = getAllCatalogItems();
  return NextResponse.json({
    ok: true,
    count: items.length,
    items,
  });
}

export async function POST(req: NextRequest) {
  let body: Partial<SubmissionInput>;
  try {
    const rawText = await req.text();
    if (rawText.length > 160_000) {
      return NextResponse.json(
        { ok: false, error: 'Ukuran payload melebihi batas 160 KB.' },
        { status: 413 },
      );
    }
    body = JSON.parse(rawText) as Partial<SubmissionInput>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Body permintaan harus berupa JSON yang valid.' },
      { status: 400 },
    );
  }

  const result = validateAndBuildSubmission(body);
  if (!result.ok || !result.data) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Validasi formulir gagal. Periksa kembali isian wajib.',
        errors: result.errors,
      },
      { status: 400 },
    );
  }

  const saved = addSubmittedItem(result.data);
  return NextResponse.json(
    {
      ok: true,
      item: saved,
    },
    { status: 201 },
  );
}
