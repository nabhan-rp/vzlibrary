import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import {
  buildOidcAuthorizeUrl,
  buildSecureCookieHeader,
  createPkceChallengeS256,
  createPkceCookieValue,
  generateRandomBase64Url,
  isRequestHttps,
  resolveCallbackUriForRequest,
  resolveOidcClientId,
  resolveOidcIssuer,
  sanitizeReturnToPath,
  VZ_PKCE_COOKIE_NAME,
} from '@/lib/vzAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const cfEnv = getCloudflareEnv();
  const issuer = resolveOidcIssuer(cfEnv);
  const clientId = resolveOidcClientId(cfEnv);
  const redirectUri = resolveCallbackUriForRequest(request);
  const returnTo = sanitizeReturnToPath(request.nextUrl.searchParams.get('returnTo'));

  const state = generateRandomBase64Url(24);
  const nonce = generateRandomBase64Url(24);
  const codeVerifier = generateRandomBase64Url(48);
  const codeChallenge = await createPkceChallengeS256(codeVerifier);

  const { token, maxAgeSeconds } = await createPkceCookieValue(
    {
      state,
      codeVerifier,
      nonce,
      redirectUri,
      returnTo,
      createdAt: Date.now(),
    },
    cfEnv,
  );

  const authorizeUrl = buildOidcAuthorizeUrl({
    issuer,
    clientId,
    redirectUri,
    state,
    nonce,
    codeChallenge,
  });

  const response = NextResponse.redirect(authorizeUrl, 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.append(
    'Set-Cookie',
    buildSecureCookieHeader({
      name: VZ_PKCE_COOKIE_NAME,
      value: token,
      maxAgeSeconds,
      isHttps: isRequestHttps(request),
    }),
  );
  return response;
}
