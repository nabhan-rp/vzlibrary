import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv, readRuntimeEnvVar } from '@/lib/cloudflareEnv';
import {
  buildSecureCookieHeader,
  claimsToAuthenticatedUser,
  constantTimeEqual,
  createSessionCookieValue,
  fetchAccountsUserInfo,
  isRequestHttps,
  readPkceCookieTransaction,
  resolveOidcClientId,
  resolveOidcIssuer,
  sanitizeReturnToPath,
  verifyOidcJwtWithJwks,
  VZ_PKCE_COOKIE_NAME,
  VZ_SESSION_COOKIE_NAME,
} from '@/lib/vzAuth';

export const dynamic = 'force-dynamic';

function buildRedirectTarget(request: NextRequest, pathWithQuery: string): URL {
  const safePath = sanitizeReturnToPath(pathWithQuery);
  const reqUrl = new URL(request.url);
  return new URL(safePath, reqUrl.origin);
}

export async function GET(request: NextRequest) {
  const cfEnv = getCloudflareEnv();
  const isHttps = isRequestHttps(request);
  const clearPkceCookie = buildSecureCookieHeader({
    name: VZ_PKCE_COOKIE_NAME,
    value: '',
    maxAgeSeconds: 0,
    isHttps,
  });

  const errorParam = request.nextUrl.searchParams.get('error');
  if (errorParam) {
    const resp = NextResponse.redirect(buildRedirectTarget(request, '/?auth=cancelled'), 302);
    resp.headers.set('Cache-Control', 'no-store');
    resp.headers.append('Set-Cookie', clearPkceCookie);
    return resp;
  }

  const code = (request.nextUrl.searchParams.get('code') || '').trim();
  const state = (request.nextUrl.searchParams.get('state') || '').trim();
  const tx = await readPkceCookieTransaction(request, cfEnv);

  if (!code || !state || !tx || !constantTimeEqual(state, tx.state)) {
    const resp = NextResponse.redirect(buildRedirectTarget(request, '/?auth=invalid_state'), 302);
    resp.headers.set('Cache-Control', 'no-store');
    resp.headers.append('Set-Cookie', clearPkceCookie);
    return resp;
  }

  const issuer = resolveOidcIssuer(cfEnv);
  const clientId = resolveOidcClientId(cfEnv);
  const clientSecret = readRuntimeEnvVar('VZ_OIDC_CLIENT_SECRET', cfEnv);
  const accountsService = cfEnv.VZACCOUNTS;

  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('code', code);
  form.set('redirect_uri', tx.redirectUri);
  form.set('client_id', clientId);
  form.set('code_verifier', tx.codeVerifier);
  if (clientSecret) {
    form.set('client_secret', clientSecret);
  }

  const tokenEndpoint = `${issuer}/oauth/token`;
  let tokenPayload: {
    access_token?: string;
    id_token?: string;
    token_type?: string;
  } | null = null;

  try {
    const tokenReq = new Request(tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
    });
    const tokenResp = accountsService
      ? await accountsService.fetch(tokenReq)
      : await fetch(tokenReq, { signal: AbortSignal.timeout(7000) });

    if (!tokenResp.ok) {
      const resp = NextResponse.redirect(buildRedirectTarget(request, '/?auth=exchange_failed'), 302);
      resp.headers.set('Cache-Control', 'no-store');
      resp.headers.append('Set-Cookie', clearPkceCookie);
      return resp;
    }

    tokenPayload = (await tokenResp.json()) as {
      access_token?: string;
      id_token?: string;
      token_type?: string;
    };
  } catch {
    const resp = NextResponse.redirect(buildRedirectTarget(request, '/?auth=provider_unavailable'), 302);
    resp.headers.set('Cache-Control', 'no-store');
    resp.headers.append('Set-Cookie', clearPkceCookie);
    return resp;
  }

  let verifiedClaims: Record<string, unknown> | null = null;

  if (typeof tokenPayload?.id_token === 'string' && tokenPayload.id_token.trim()) {
    verifiedClaims = await verifyOidcJwtWithJwks({
      token: tokenPayload.id_token,
      issuer,
      expectedAudience: clientId,
      expectedNonce: tx.nonce,
      accountsService,
    });
  }

  if (typeof tokenPayload?.access_token === 'string' && tokenPayload.access_token.trim()) {
    const userInfo = await fetchAccountsUserInfo({
      accessToken: tokenPayload.access_token,
      issuer,
      accountsService,
    });
    if (userInfo) {
      if (!verifiedClaims) {
        verifiedClaims = userInfo;
      } else if (userInfo.sub === verifiedClaims.sub) {
        verifiedClaims = { ...userInfo, ...verifiedClaims };
      }
    }
  }

  const user = verifiedClaims
    ? claimsToAuthenticatedUser(
        verifiedClaims,
        accountsService ? 'service-binding' : 'jwks',
      )
    : null;

  if (!user) {
    const resp = NextResponse.redirect(buildRedirectTarget(request, '/?auth=verification_failed'), 302);
    resp.headers.set('Cache-Control', 'no-store');
    resp.headers.append('Set-Cookie', clearPkceCookie);
    return resp;
  }

  const session = await createSessionCookieValue(user, cfEnv);
  const response = NextResponse.redirect(buildRedirectTarget(request, tx.returnTo), 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.append('Set-Cookie', clearPkceCookie);
  response.headers.append(
    'Set-Cookie',
    buildSecureCookieHeader({
      name: VZ_SESSION_COOKIE_NAME,
      value: session.token,
      maxAgeSeconds: session.maxAgeSeconds,
      isHttps,
    }),
  );
  return response;
}
