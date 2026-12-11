import { getCloudflareEnv, readRuntimeEnvVar, type VzLibraryCloudflareEnv } from './cloudflareEnv';
import { isProductionVzLibraryHost, normalizeHostname } from './hostRouter';
import type { ServiceFetcherLike } from './vzLinksClient';

export const VZ_ACCOUNTS_DEFAULT_ISSUER = 'https://accounts.vz.gay';
export const VZ_MYACCOUNT_DEFAULT_URL = 'https://myaccount.vz.gay';
export const VZ_OIDC_DEFAULT_CLIENT_ID = 'vzlibrary';
export const VZ_OIDC_DEFAULT_SCOPE = 'openid profile email';

export const VZ_SESSION_COOKIE_NAME = 'vz_library_session';
export const VZ_PKCE_COOKIE_NAME = 'vz_library_pkce';

const SESSION_TTL_SECONDS = 3600;
const PKCE_TTL_SECONDS = 600;
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;

export interface VzAuthenticatedUser {
  vzSub: string;
  legacyAuth0Sub: string | null;
  primaryEmail: string | null;
  vzMail: string | null;
  preferredUsername: string | null;
  name: string;
  verifiedBy: 'jwks' | 'service-binding' | 'session-cookie';
}

export interface VzIdentityLookupInput {
  vzSub?: string | null;
  legacyAuth0Sub?: string | null;
  primaryEmail?: string | null;
  vzMail?: string | null;
}

export interface VzPkceTransaction {
  state: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  returnTo: string;
  createdAt: number;
}

export interface VzSessionPayload {
  sub: string;
  legacySub?: string | null;
  email?: string | null;
  vzMail?: string | null;
  username?: string | null;
  name: string;
  iat: number;
  exp: number;
}

interface JwkEntry extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

interface JwksCacheEntry {
  fetchedAt: number;
  keys: JwkEntry[];
}

const jwksCache = new Map<string, JwksCacheEntry>();

// Ephemeral per-isolate fallback signing key when SESSION_SECRET is not configured yet
let ephemeralFallbackSecret: string | null = null;

function getWebCrypto(): Crypto {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this runtime.');
}

export function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecodeBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function base64UrlEncodeUtf8(value: string): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(value));
}

export function base64UrlDecodeUtf8(value: string): string {
  return new TextDecoder().decode(base64UrlDecodeBytes(value));
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export function generateRandomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  getWebCrypto().getRandomValues(bytes);
  return base64UrlEncodeBytes(bytes);
}

export async function createPkceChallengeS256(codeVerifier: string): Promise<string> {
  const digest = await getWebCrypto().subtle.digest(
    'SHA-256',
    new TextEncoder().encode(codeVerifier),
  );
  return base64UrlEncodeBytes(new Uint8Array(digest));
}

export async function verifyPkceS256(
  codeVerifier: string,
  expectedChallenge: string,
): Promise<boolean> {
  if (!codeVerifier || !expectedChallenge) return false;
  const computed = await createPkceChallengeS256(codeVerifier);
  return constantTimeEqual(computed, expectedChallenge);
}

export function resolveOidcIssuer(env?: Partial<VzLibraryCloudflareEnv> | null): string {
  const configured = readRuntimeEnvVar('VZ_ACCOUNTS_ISSUER', env);
  if (!configured) return VZ_ACCOUNTS_DEFAULT_ISSUER;
  try {
    const parsed = new URL(configured);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'accounts.vz.gay' || parsed.hostname.endsWith('.vz.gay'))
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back to canonical issuer
  }
  return VZ_ACCOUNTS_DEFAULT_ISSUER;
}

export function resolveOidcClientId(env?: Partial<VzLibraryCloudflareEnv> | null): string {
  return readRuntimeEnvVar('VZ_OIDC_CLIENT_ID', env) || VZ_OIDC_DEFAULT_CLIENT_ID;
}

/**
 * Sanitizes relative returnTo destinations strictly to prevent open redirects.
 */
export function sanitizeReturnToPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return '/';
  }
  return trimmed.slice(0, 256);
}

/**
 * Resolves the callback URI for the current VZ Library subdomain (or local dev host).
 */
export function resolveCallbackUriForRequest(request: Request): string {
  const url = new URL(request.url);
  const rawHost =
    request.headers.get('x-vz-original-host') ||
    request.headers.get('x-original-host') ||
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    url.host;

  const firstHost = rawHost.split(',')[0]?.trim() || url.host;
  const normalized = normalizeHostname(firstHost);

  if (isProductionVzLibraryHost(normalized)) {
    return `https://${normalized}/api/auth/callback`;
  }

  const protocol =
    firstHost.startsWith('localhost') || firstHost.startsWith('127.0.0.1')
      ? 'http:'
      : url.protocol;
  return `${protocol}//${firstHost}/api/auth/callback`;
}

export function buildOidcAuthorizeUrl(options: {
  issuer: string;
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  scope?: string;
}): string {
  const authorizeUrl = new URL(`${options.issuer.replace(/\/+$/, '')}/oauth/authorize`);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('client_id', options.clientId);
  authorizeUrl.searchParams.set('redirect_uri', options.redirectUri);
  authorizeUrl.searchParams.set('scope', options.scope || VZ_OIDC_DEFAULT_SCOPE);
  authorizeUrl.searchParams.set('state', options.state);
  authorizeUrl.searchParams.set('nonce', options.nonce);
  authorizeUrl.searchParams.set('code_challenge', options.codeChallenge);
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');
  return authorizeUrl.toString();
}

/**
 * Builds deduplicated dual-identity candidate keys for `library_bookmarks.user_id` lookups
 * so users migrating from legacy Auth0 or matching via email / @imy.li retain their shelf.
 */
export function buildDualIdentityCandidates(input: VzIdentityLookupInput): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw: string | null | undefined, normalizeEmail = false) => {
    if (!raw || typeof raw !== 'string') return;
    const cleaned = raw.trim();
    if (!cleaned || cleaned.length > 256) return;
    const value = normalizeEmail ? cleaned.toLowerCase() : cleaned;
    if (!seen.has(value)) {
      seen.add(value);
      candidates.push(value);
    }
  };

  pushUnique(input.vzSub, false);
  pushUnique(input.legacyAuth0Sub, false);
  pushUnique(input.primaryEmail, true);
  pushUnique(input.vzMail, true);

  return candidates.slice(0, 6);
}

function getSessionSigningSecret(env?: Partial<VzLibraryCloudflareEnv> | null): string {
  const configured = readRuntimeEnvVar('SESSION_SECRET', env);
  if (configured.length >= 16) return configured;

  if (!ephemeralFallbackSecret) {
    ephemeralFallbackSecret = generateRandomBase64Url(32);
  }
  return ephemeralFallbackSecret;
}

async function signHmacSha256(data: string, secret: string): Promise<string> {
  const crypto = getWebCrypto();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return base64UrlEncodeBytes(new Uint8Array(sig));
}

export async function sealSignedToken<T extends object>(
  payload: T,
  env?: Partial<VzLibraryCloudflareEnv> | null,
): Promise<string> {
  const secret = getSessionSigningSecret(env);
  const encoded = base64UrlEncodeUtf8(JSON.stringify(payload));
  const sig = await signHmacSha256(encoded, secret);
  return `${encoded}.${sig}`;
}

export async function openSignedToken<T>(
  token: string | null | undefined,
  env?: Partial<VzLibraryCloudflareEnv> | null,
): Promise<T | null> {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot >= token.length - 1) return null;

  const encoded = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);
  const secret = getSessionSigningSecret(env);
  const expectedSig = await signHmacSha256(encoded, secret);

  if (!constantTimeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    return JSON.parse(base64UrlDecodeUtf8(encoded)) as T;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      map[key] = decodeURIComponent(val);
    }
  }
  return map;
}

export function buildSecureCookieHeader(options: {
  name: string;
  value: string;
  maxAgeSeconds: number;
  isHttps: boolean;
}): string {
  const parts = [
    `${options.name}=${encodeURIComponent(options.value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
  ];

  if (options.isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  return parts.join('; ');
}

export function isRequestHttps(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0]?.trim().toLowerCase() === 'https';
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

export function verifySameOriginMutation(request: Request): boolean {
  const origin = request.headers.get('origin');
  const xRequestedWith = request.headers.get('x-requested-with');
  if (xRequestedWith === 'XMLHttpRequest' || xRequestedWith === 'VZLibrary') {
    return true;
  }
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const reqHost = (
      request.headers.get('x-vz-original-host') ||
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      new URL(request.url).host
    )
      .split(',')[0]
      ?.trim()
      .toLowerCase();
    return Boolean(reqHost && originHost === reqHost);
  } catch {
    return false;
  }
}

async function fetchJwksKeys(options: {
  issuer: string;
  accountsService?: ServiceFetcherLike;
  fetchImpl?: typeof fetch;
}): Promise<JwkEntry[]> {
  const jwksUrl = `${options.issuer.replace(/\/+$/, '')}/.well-known/jwks.json`;
  const cached = jwksCache.get(jwksUrl);
  if (cached && Date.now() - cached.fetchedAt < JWKS_CACHE_TTL_MS) {
    return cached.keys;
  }

  const response = options.accountsService
    ? await options.accountsService.fetch(new Request(jwksUrl, { method: 'GET' }))
    : await (options.fetchImpl ?? fetch)(jwksUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });

  if (!response.ok) {
    throw new Error(`Failed to load JWKS (${response.status})`);
  }

  const body = (await response.json()) as { keys?: JwkEntry[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache.set(jwksUrl, { fetchedAt: Date.now(), keys });
  return keys;
}

export function clearJwksCacheForTests(): void {
  jwksCache.clear();
}

export async function verifyOidcJwtWithJwks(options: {
  token: string;
  issuer: string;
  expectedAudience?: string;
  expectedNonce?: string;
  jwksKeys?: JwkEntry[];
  accountsService?: ServiceFetcherLike;
  fetchImpl?: typeof fetch;
  nowEpochSeconds?: number;
}): Promise<Record<string, unknown> | null> {
  const segments = options.token.split('.');
  if (segments.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = segments;
  let header: { alg?: string; kid?: string; typ?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecodeUtf8(headerB64)) as {
      alg?: string;
      kid?: string;
      typ?: string;
    };
    payload = JSON.parse(base64UrlDecodeUtf8(payloadB64)) as Record<string, unknown>;
  } catch {
    return null;
  }

  const alg = header.alg;
  if (alg !== 'ES256' && alg !== 'RS256') {
    return null;
  }

  const now = options.nowEpochSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now - 30) {
    return null;
  }
  if (typeof payload.nbf === 'number' && payload.nbf > now + 30) {
    return null;
  }
  if (typeof payload.iss !== 'string' || payload.iss.replace(/\/+$/, '') !== options.issuer.replace(/\/+$/, '')) {
    return null;
  }

  if (options.expectedAudience) {
    const aud = payload.aud;
    const audMatches =
      aud === options.expectedAudience ||
      (Array.isArray(aud) && aud.includes(options.expectedAudience));
    if (!audMatches) return null;
  }

  if (options.expectedNonce && payload.nonce !== options.expectedNonce) {
    return null;
  }

  let keys: JwkEntry[];
  try {
    keys =
      options.jwksKeys ??
      (await fetchJwksKeys({
        issuer: options.issuer,
        accountsService: options.accountsService,
        fetchImpl: options.fetchImpl,
      }));
  } catch {
    return null;
  }

  const matchingKeys = header.kid
    ? keys.filter((k) => k.kid === header.kid)
    : keys;
  const candidateKeys = matchingKeys.length > 0 ? matchingKeys : keys;

  const crypto = getWebCrypto();
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlDecodeBytes(sigB64);

  for (const jwk of candidateKeys) {
    try {
      if (alg === 'ES256' && jwk.kty === 'EC') {
        const publicKey = await crypto.subtle.importKey(
          'jwk',
          jwk,
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['verify'],
        );
        const valid = await crypto.subtle.verify(
          { name: 'ECDSA', hash: 'SHA-256' },
          publicKey,
          signatureBytes.buffer.slice(
            signatureBytes.byteOffset,
            signatureBytes.byteOffset + signatureBytes.byteLength,
          ) as ArrayBuffer,
          signingInput,
        );
        if (valid) return payload;
      } else if (alg === 'RS256' && jwk.kty === 'RSA') {
        const publicKey = await crypto.subtle.importKey(
          'jwk',
          jwk,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify'],
        );
        const valid = await crypto.subtle.verify(
          'RSASSA-PKCS1-v1_5',
          publicKey,
          signatureBytes.buffer.slice(
            signatureBytes.byteOffset,
            signatureBytes.byteOffset + signatureBytes.byteLength,
          ) as ArrayBuffer,
          signingInput,
        );
        if (valid) return payload;
      }
    } catch {
      // Try next JWK
    }
  }

  return null;
}

export async function fetchAccountsUserInfo(options: {
  accessToken: string;
  issuer: string;
  accountsService?: ServiceFetcherLike;
  fetchImpl?: typeof fetch;
}): Promise<Record<string, unknown> | null> {
  const endpoint = `${options.issuer.replace(/\/+$/, '')}/oauth/userinfo`;
  const init: RequestInit = {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${options.accessToken}`,
      Accept: 'application/json',
    },
  };

  try {
    const resp = options.accountsService
      ? await options.accountsService.fetch(new Request(endpoint, init))
      : await (options.fetchImpl ?? fetch)(endpoint, {
          ...init,
          signal: AbortSignal.timeout(5000),
        });
    if (!resp.ok) return null;
    const data = (await resp.json()) as Record<string, unknown>;
    return typeof data.sub === 'string' && data.sub.trim() ? data : null;
  } catch {
    return null;
  }
}

export function claimsToAuthenticatedUser(
  claims: Record<string, unknown>,
  verifiedBy: VzAuthenticatedUser['verifiedBy'],
): VzAuthenticatedUser | null {
  const sub = typeof claims.sub === 'string' ? claims.sub.trim() : '';
  if (!sub) return null;

  const legacyRaw =
    typeof claims.legacy_auth0_sub === 'string'
      ? claims.legacy_auth0_sub
      : typeof claims.legacy_sub === 'string'
        ? claims.legacy_sub
        : typeof claims.legacySub === 'string'
          ? claims.legacySub
          : null;

  const emailRaw = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : null;
  const vzMailRaw =
    typeof claims.vz_mail === 'string'
      ? claims.vz_mail.trim().toLowerCase()
      : typeof claims.vzMail === 'string'
        ? claims.vzMail.trim().toLowerCase()
        : null;
  const usernameRaw =
    typeof claims.preferred_username === 'string'
      ? claims.preferred_username.trim()
      : typeof claims.username === 'string'
        ? claims.username.trim()
        : null;
  const displayName =
    (typeof claims.name === 'string' && claims.name.trim()) ||
    usernameRaw ||
    emailRaw ||
    'Pengguna VZ';

  return {
    vzSub: sub,
    legacyAuth0Sub: legacyRaw && legacyRaw.trim() ? legacyRaw.trim() : null,
    primaryEmail: emailRaw || null,
    vzMail: vzMailRaw || null,
    preferredUsername: usernameRaw || null,
    name: displayName,
    verifiedBy,
  };
}

/**
 * Resolves the authenticated VZ Library user from either:
 * 1. `Authorization: Bearer <token>` (verified via JWKS or `VZACCOUNTS` Service Binding `/oauth/userinfo`)
 * 2. Signed HttpOnly session cookie (`vz_library_session`)
 */
export async function authenticateLibraryRequest(
  request: Request,
  explicitEnv?: Partial<VzLibraryCloudflareEnv> | null,
  fetchImpl?: typeof fetch,
): Promise<VzAuthenticatedUser | null> {
  const env = explicitEnv ?? getCloudflareEnv();
  const issuer = resolveOidcIssuer(env);
  const clientId = resolveOidcClientId(env);
  const accountsService = env.VZACCOUNTS;

  const authHeader = request.headers.get('authorization') || '';
  const bearerMatch = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  if (bearerMatch) {
    const token = bearerMatch[1];

    // Prefer VZACCOUNTS Service Binding /oauth/userinfo when bound, plus JWKS verification
    const jwtClaims = await verifyOidcJwtWithJwks({
      token,
      issuer,
      expectedAudience: clientId,
      accountsService,
      fetchImpl,
    });
    if (jwtClaims) {
      const user = claimsToAuthenticatedUser(jwtClaims, 'jwks');
      if (user) return user;
    }

    const userInfo = await fetchAccountsUserInfo({
      accessToken: token,
      issuer,
      accountsService,
      fetchImpl,
    });
    if (userInfo) {
      return claimsToAuthenticatedUser(
        userInfo,
        accountsService ? 'service-binding' : 'jwks',
      );
    }

    return null;
  }

  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const sessionToken = cookies[VZ_SESSION_COOKIE_NAME];
  if (!sessionToken) return null;

  const payload = await openSignedToken<VzSessionPayload>(sessionToken, env);
  if (!payload || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    return null;
  }

  return claimsToAuthenticatedUser(payload as unknown as Record<string, unknown>, 'session-cookie');
}

export async function createSessionCookieValue(
  user: VzAuthenticatedUser,
  env?: Partial<VzLibraryCloudflareEnv> | null,
): Promise<{ token: string; maxAgeSeconds: number }> {
  const now = Math.floor(Date.now() / 1000);
  const payload: VzSessionPayload = {
    sub: user.vzSub,
    legacySub: user.legacyAuth0Sub,
    email: user.primaryEmail,
    vzMail: user.vzMail,
    username: user.preferredUsername,
    name: user.name,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const token = await sealSignedToken(payload, env);
  return { token, maxAgeSeconds: SESSION_TTL_SECONDS };
}

export async function createPkceCookieValue(
  tx: VzPkceTransaction,
  env?: Partial<VzLibraryCloudflareEnv> | null,
): Promise<{ token: string; maxAgeSeconds: number }> {
  const token = await sealSignedToken(tx, env);
  return { token, maxAgeSeconds: PKCE_TTL_SECONDS };
}

export async function readPkceCookieTransaction(
  request: Request,
  env?: Partial<VzLibraryCloudflareEnv> | null,
): Promise<VzPkceTransaction | null> {
  const cookies = parseCookieHeader(request.headers.get('cookie'));
  const raw = cookies[VZ_PKCE_COOKIE_NAME];
  if (!raw) return null;
  const tx = await openSignedToken<VzPkceTransaction>(raw, env);
  if (!tx || typeof tx.state !== 'string' || typeof tx.codeVerifier !== 'string') {
    return null;
  }
  if (Date.now() - tx.createdAt > PKCE_TTL_SECONDS * 1000) {
    return null;
  }
  return tx;
}
