import { NextRequest, NextResponse } from 'next/server';
import {
  buildSecureCookieHeader,
  isRequestHttps,
  sanitizeReturnToPath,
  verifySameOriginMutation,
  VZ_PKCE_COOKIE_NAME,
  VZ_SESSION_COOKIE_NAME,
} from '@/lib/vzAuth';

export const dynamic = 'force-dynamic';

function attachClearCookies(response: NextResponse, request: NextRequest): NextResponse {
  const isHttps = isRequestHttps(request);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.append(
    'Set-Cookie',
    buildSecureCookieHeader({
      name: VZ_SESSION_COOKIE_NAME,
      value: '',
      maxAgeSeconds: 0,
      isHttps,
    }),
  );
  response.headers.append(
    'Set-Cookie',
    buildSecureCookieHeader({
      name: VZ_PKCE_COOKIE_NAME,
      value: '',
      maxAgeSeconds: 0,
      isHttps,
    }),
  );
  return response;
}

export async function POST(request: NextRequest) {
  if (!verifySameOriginMutation(request)) {
    return NextResponse.json({ ok: false, error: 'FORBIDDEN_ORIGIN' }, { status: 403 });
  }
  const response = NextResponse.json({ ok: true, signedOut: true });
  return attachClearCookies(response, request);
}

export async function GET(request: NextRequest) {
  const returnTo = sanitizeReturnToPath(request.nextUrl.searchParams.get('returnTo'));
  const target = new URL(returnTo, new URL(request.url).origin);
  const response = NextResponse.redirect(target, 302);
  return attachClearCookies(response, request);
}
