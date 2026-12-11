import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { ensureShardSchema, extractLibraryD1Bindings } from '@/lib/d1Router';
import { queryDualIdentityBookmarks } from '@/lib/userSummary';
import {
  authenticateLibraryRequest,
  buildDualIdentityCandidates,
  verifySameOriginMutation,
} from '@/lib/vzAuth';

export const dynamic = 'force-dynamic';

const VALID_ITEM_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,95}$/i;

function buildInPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

/**
 * Authenticated dual-identity reading shelf endpoint backed by `LIBRARY_DB.library_bookmarks`.
 * Reads across (`vzSub`, `legacyAuth0Sub`, `primaryEmail`, `vzMail`) so legacy bookmarks stay visible.
 */
export async function GET(request: NextRequest) {
  const cfEnv = getCloudflareEnv();
  const user = await authenticateLibraryRequest(request, cfEnv);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'AUTHENTICATION_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const bindings = extractLibraryD1Bindings(cfEnv);
  if (!bindings.master) {
    return NextResponse.json(
      {
        ok: true,
        bookmarks: [],
        savedIds: [],
        readingProgress: {},
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  await ensureShardSchema(bindings.master, 'master').catch(() => undefined);
  const candidates = buildDualIdentityCandidates(user);
  const rows = await queryDualIdentityBookmarks(bindings.master, candidates);

  const progressMap: Record<string, number> = {};
  const savedIds: string[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    if (!seen.has(row.item_id)) {
      seen.add(row.item_id);
      savedIds.push(row.item_id);
      progressMap[row.item_id] = Number(row.progress_pct || 0);
    } else {
      progressMap[row.item_id] = Math.max(
        progressMap[row.item_id] ?? 0,
        Number(row.progress_pct || 0),
      );
    }
  }

  return NextResponse.json(
    {
      ok: true,
      bookmarks: rows.map((row) => ({
        itemId: row.item_id,
        progressPct: Number(row.progress_pct || 0),
        readingXp: Number(row.reading_xp || 0),
        updatedAt: row.updated_at,
      })),
      savedIds,
      readingProgress: progressMap,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: NextRequest) {
  const hasBearer = /^Bearer\s+/i.test(request.headers.get('authorization') || '');
  if (!hasBearer && !verifySameOriginMutation(request)) {
    return NextResponse.json({ ok: false, error: 'FORBIDDEN_ORIGIN' }, { status: 403 });
  }

  const cfEnv = getCloudflareEnv();
  const user = await authenticateLibraryRequest(request, cfEnv);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'AUTHENTICATION_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    itemId?: unknown;
    progressPct?: unknown;
    readingXp?: unknown;
  } | null;

  const itemId = typeof body?.itemId === 'string' ? body.itemId.trim() : '';
  if (!itemId || !VALID_ITEM_ID_PATTERN.test(itemId)) {
    return NextResponse.json(
      { ok: false, error: 'INVALID_ITEM_ID' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const progressPct = Math.max(
    0,
    Math.min(100, Math.round(Number(body?.progressPct ?? 0) || 0)),
  );
  const readingXp = Math.max(
    0,
    Math.min(100_000, Math.round(Number(body?.readingXp ?? 0) || 0)),
  );

  const bindings = extractLibraryD1Bindings(cfEnv);
  if (bindings.master) {
    await ensureShardSchema(bindings.master, 'master').catch(() => undefined);
    await bindings.master
      .prepare(
        `INSERT INTO library_bookmarks (user_id, item_id, progress_pct, reading_xp, updated_at)
         VALUES (?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, item_id) DO UPDATE SET
           progress_pct = MAX(progress_pct, excluded.progress_pct),
           reading_xp = MAX(reading_xp, excluded.reading_xp),
           updated_at = datetime('now')`,
      )
      .bind(user.vzSub, itemId, progressPct, readingXp)
      .run();
  }

  return NextResponse.json(
    {
      ok: true,
      itemId,
      progressPct,
      readingXp,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function DELETE(request: NextRequest) {
  const hasBearer = /^Bearer\s+/i.test(request.headers.get('authorization') || '');
  if (!hasBearer && !verifySameOriginMutation(request)) {
    return NextResponse.json({ ok: false, error: 'FORBIDDEN_ORIGIN' }, { status: 403 });
  }

  const cfEnv = getCloudflareEnv();
  const user = await authenticateLibraryRequest(request, cfEnv);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: 'AUTHENTICATION_REQUIRED' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const itemId = (request.nextUrl.searchParams.get('itemId') || '').trim();
  if (!itemId || !VALID_ITEM_ID_PATTERN.test(itemId)) {
    return NextResponse.json(
      { ok: false, error: 'INVALID_ITEM_ID' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const bindings = extractLibraryD1Bindings(cfEnv);
  if (bindings.master) {
    await ensureShardSchema(bindings.master, 'master').catch(() => undefined);
    const candidates = buildDualIdentityCandidates(user);
    const lowerCandidates = candidates.map((v) => v.toLowerCase());
    const placeholders = buildInPlaceholders(candidates.length);
    await bindings.master
      .prepare(
        `DELETE FROM library_bookmarks
         WHERE item_id = ? AND (user_id IN (${placeholders}) OR LOWER(user_id) IN (${placeholders}))`,
      )
      .bind(itemId, ...candidates, ...lowerCandidates)
      .run();
  }

  return NextResponse.json(
    { ok: true, removed: itemId },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
