import { NextRequest, NextResponse } from 'next/server';
import { resolveLibraryHost } from '@/lib/hostRouter';
import {
  createVzLibraryShortlink,
  validateLibraryShortlinkInput,
  VZ_LINKS_CONFIG,
  type VzLinksShortlinkInput,
} from '@/lib/vzLinksClient';

export const runtime = 'edge';

/**
 * Fallback Next.js Edge Route for VZ Links (`links.vz.gay` / `imy.li`).
 * On Cloudflare Workers deployments, `cloudflare/worker-library.ts` intercepts this route
 * directly via zero-latency Worker-to-Worker Service Binding (`VZLINKS_SERVICE` -> `vzmail`).
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    binding: VZ_LINKS_CONFIG.bindingName,
    service: VZ_LINKS_CONFIG.workerServiceName,
    bound: false,
    transport: 'https-fallback',
    linksOrigin: process.env.VZ_LINKS_ORIGIN || VZ_LINKS_CONFIG.linksOrigin,
    shortlinkDomain: process.env.VZ_SHORTLINK_DOMAIN || VZ_LINKS_CONFIG.shortlinkDomain,
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Partial<VzLinksShortlinkInput> | null;
  const validated = validateLibraryShortlinkInput(body);
  if (!validated.ok || !validated.data) {
    return NextResponse.json(
      { ok: false, errors: validated.errors },
      { status: 400 },
    );
  }

  const brand = resolveLibraryHost(
    req.headers.get('x-vz-portal-host') || req.headers.get('host'),
  );

  const result = await createVzLibraryShortlink({
    payload: validated.data,
    callerHost: brand.host,
    linksOrigin: process.env.VZ_LINKS_ORIGIN,
    shortlinkDomain: process.env.VZ_SHORTLINK_DOMAIN,
    ecosystemApiKey: process.env.VZ_ECOSYSTEM_API_KEY,
    authorizationHeader: req.headers.get('authorization'),
    clientIp: req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for'),
  });

  return NextResponse.json(result, {
    status: result.status,
    headers: {
      'X-VZ-Links-Transport': result.transport,
    },
  });
}
