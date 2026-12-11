import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authenticateLibraryRequest,
  base64UrlEncodeBytes,
  base64UrlEncodeUtf8,
  buildDualIdentityCandidates,
  buildOidcAuthorizeUrl,
  clearJwksCacheForTests,
  constantTimeEqual,
  createPkceChallengeS256,
  createSessionCookieValue,
  generateRandomBase64Url,
  openSignedToken,
  resolveCallbackUriForRequest,
  sanitizeReturnToPath,
  sealSignedToken,
  verifyOidcJwtWithJwks,
  verifyPkceS256,
  verifySameOriginMutation,
  VZ_SESSION_COOKIE_NAME,
} from './vzAuth';

async function generateTestEs256KeyPairAndSignJwt(payload: Record<string, unknown>, kid = 'vzaccounts-es256-test') {
  const keyPair = await globalThis.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );

  const publicJwk = (await globalThis.crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey & {
    kid?: string;
    alg?: string;
    use?: string;
  };
  publicJwk.kid = kid;
  publicJwk.alg = 'ES256';
  publicJwk.use = 'sig';

  const headerB64 = base64UrlEncodeUtf8(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }));
  const payloadB64 = base64UrlEncodeUtf8(JSON.stringify(payload));
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);

  const signature = await globalThis.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keyPair.privateKey,
    signingInput,
  );
  const sigB64 = base64UrlEncodeBytes(new Uint8Array(signature));

  return {
    token: `${headerB64}.${payloadB64}.${sigB64}`,
    publicJwk,
  };
}

test('PKCE S256 challenge generation and constant-time verification', async () => {
  const verifier = generateRandomBase64Url(32);
  const challenge = await createPkceChallengeS256(verifier);

  assert.equal(challenge.length, 43);
  assert.equal(await verifyPkceS256(verifier, challenge), true);
  assert.equal(await verifyPkceS256(`${verifier}-tampered`, challenge), false);
  assert.equal(constantTimeEqual('secret-abc', 'secret-abc'), true);
  assert.equal(constantTimeEqual('secret-abc', 'secret-abd'), false);
  assert.equal(constantTimeEqual('short', 'much-longer-secret'), false);
});

test('OIDC authorize URL includes S256 PKCE parameters and resolves all 6 subdomains', async () => {
  const url = buildOidcAuthorizeUrl({
    issuer: 'https://accounts.vz.gay',
    clientId: 'vzlibrary',
    redirectUri: 'https://knowledge.vz.gay/api/auth/callback',
    state: 'state-123',
    nonce: 'nonce-456',
    codeChallenge: 'challenge-789',
  });

  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://accounts.vz.gay');
  assert.equal(parsed.pathname, '/oauth/authorize');
  assert.equal(parsed.searchParams.get('response_type'), 'code');
  assert.equal(parsed.searchParams.get('client_id'), 'vzlibrary');
  assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(parsed.searchParams.get('redirect_uri'), 'https://knowledge.vz.gay/api/auth/callback');

  const hosts = [
    'library.vz.gay',
    'books.vz.gay',
    'comic.vz.gay',
    'manga.vz.gay',
    'science.vz.gay',
    'knowledge.vz.gay',
  ];
  for (const host of hosts) {
    const req = new Request(`https://${host}/api/auth/login`, {
      headers: { host },
    });
    assert.equal(resolveCallbackUriForRequest(req), `https://${host}/api/auth/callback`);
  }
});

test('ES256 JWKS verification accepts valid tokens and rejects expired, wrong-issuer, wrong-nonce, or tampered tokens', async () => {
  clearJwksCacheForTests();
  const now = Math.floor(Date.now() / 1000);
  const { token, publicJwk } = await generateTestEs256KeyPairAndSignJwt({
    iss: 'https://accounts.vz.gay',
    sub: 'vz_u_0192',
    aud: 'vzlibrary',
    nonce: 'nonce-ok',
    email: 'reader@vz.gay',
    vz_mail: 'reader@imy.li',
    legacy_auth0_sub: 'auth0|legacy-99',
    name: 'Nadia Pratama',
    iat: now - 10,
    exp: now + 600,
  });

  const valid = await verifyOidcJwtWithJwks({
    token,
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzlibrary',
    expectedNonce: 'nonce-ok',
    jwksKeys: [publicJwk],
    nowEpochSeconds: now,
  });
  assert.ok(valid);
  assert.equal(valid.sub, 'vz_u_0192');

  const wrongNonce = await verifyOidcJwtWithJwks({
    token,
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzlibrary',
    expectedNonce: 'nonce-wrong',
    jwksKeys: [publicJwk],
    nowEpochSeconds: now,
  });
  assert.equal(wrongNonce, null);

  const wrongIssuer = await verifyOidcJwtWithJwks({
    token,
    issuer: 'https://evil.example.com',
    expectedAudience: 'vzlibrary',
    jwksKeys: [publicJwk],
    nowEpochSeconds: now,
  });
  assert.equal(wrongIssuer, null);

  const expired = await verifyOidcJwtWithJwks({
    token,
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzlibrary',
    jwksKeys: [publicJwk],
    nowEpochSeconds: now + 900,
  });
  assert.equal(expired, null);

  const [h, p, s] = token.split('.');
  const tamperedSig = `${h}.${p}.${s.slice(0, -4)}AAAA`;
  const tampered = await verifyOidcJwtWithJwks({
    token: tamperedSig,
    issuer: 'https://accounts.vz.gay',
    expectedAudience: 'vzlibrary',
    jwksKeys: [publicJwk],
    nowEpochSeconds: now,
  });
  assert.equal(tampered, null);
});

test('authenticateLibraryRequest validates Bearer token via VZACCOUNTS Service Binding and signed session cookie', async () => {
  clearJwksCacheForTests();
  const env = {
    SESSION_SECRET: 'test-session-secret-0123456789abcdef',
    VZ_ACCOUNTS_ISSUER: 'https://accounts.vz.gay',
    VZ_OIDC_CLIENT_ID: 'vzlibrary',
    VZACCOUNTS: {
      fetch: async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url.endsWith('/.well-known/jwks.json')) {
          return Response.json({ keys: [] });
        }
        if (url.endsWith('/oauth/userinfo')) {
          return Response.json({
            sub: 'vz_sub_88',
            legacy_auth0_sub: 'auth0|old-88',
            email: 'Siti@VZ.GAY',
            vz_mail: 'siti@imy.li',
            preferred_username: 'siti',
            name: 'Siti Rahma',
          });
        }
        return new Response('Not Found', { status: 404 });
      },
    },
  };

  const bearerReq = new Request('https://books.vz.gay/api/bookmarks', {
    headers: { Authorization: 'Bearer opaque-access-token-123' },
  });
  const bearerUser = await authenticateLibraryRequest(bearerReq, env);
  assert.ok(bearerUser);
  assert.equal(bearerUser.vzSub, 'vz_sub_88');
  assert.equal(bearerUser.legacyAuth0Sub, 'auth0|old-88');
  assert.equal(bearerUser.primaryEmail, 'siti@vz.gay');
  assert.equal(bearerUser.vzMail, 'siti@imy.li');
  assert.equal(bearerUser.verifiedBy, 'service-binding');

  const { token: sessionToken } = await createSessionCookieValue(bearerUser, env);
  const cookieReq = new Request('https://books.vz.gay/api/bookmarks', {
    headers: { Cookie: `${VZ_SESSION_COOKIE_NAME}=${encodeURIComponent(sessionToken)}` },
  });
  const cookieUser = await authenticateLibraryRequest(cookieReq, env);
  assert.ok(cookieUser);
  assert.equal(cookieUser.vzSub, 'vz_sub_88');
  assert.equal(cookieUser.verifiedBy, 'session-cookie');

  const tamperedCookieReq = new Request('https://books.vz.gay/api/bookmarks', {
    headers: { Cookie: `${VZ_SESSION_COOKIE_NAME}=${encodeURIComponent(`${sessionToken}x`)}` },
  });
  assert.equal(await authenticateLibraryRequest(tamperedCookieReq, env), null);
});

test('signed token sealing, dual-identity deduplication, returnTo sanitization, and CSRF check', async () => {
  const env = { SESSION_SECRET: 'strong-secret-key-for-hmac-signing-123' };
  const sealed = await sealSignedToken({ hello: 'world' }, env);
  assert.deepEqual(await openSignedToken<{ hello: string }>(sealed, env), { hello: 'world' });
  assert.equal(await openSignedToken(sealed, { SESSION_SECRET: 'different-secret-key-987654321' }), null);

  const candidates = buildDualIdentityCandidates({
    vzSub: 'vz_u_1',
    legacyAuth0Sub: 'auth0|legacy-1',
    primaryEmail: 'User@Example.COM',
    vzMail: 'user@imy.li',
  });
  assert.deepEqual(candidates, ['vz_u_1', 'auth0|legacy-1', 'user@example.com', 'user@imy.li']);

  assert.equal(sanitizeReturnToPath('/books?q=atlas'), '/books?q=atlas');
  assert.equal(sanitizeReturnToPath('https://evil.example/phish'), '/');
  assert.equal(sanitizeReturnToPath('//evil.example/phish'), '/');
  assert.equal(sanitizeReturnToPath('/\\evil.example'), '/');

  const sameOriginReq = new Request('https://library.vz.gay/api/bookmarks', {
    method: 'POST',
    headers: { Origin: 'https://library.vz.gay', Host: 'library.vz.gay' },
  });
  assert.equal(verifySameOriginMutation(sameOriginReq), true);

  const crossOriginReq = new Request('https://library.vz.gay/api/bookmarks', {
    method: 'POST',
    headers: { Origin: 'https://evil.example', Host: 'library.vz.gay' },
  });
  assert.equal(verifySameOriginMutation(crossOriginReq), false);
});
