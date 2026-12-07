import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildVzLinksForwardHeaders,
  createVzLibraryShortlink,
  type ServiceFetcherLike,
  validateLibraryShortlinkInput,
  VZ_LINKS_CONFIG,
} from './vzLinksClient';

test('VZ_LINKS_CONFIG points to vzmail Worker binding and canonical links.vz.gay / imy.li hosts', () => {
  assert.equal(VZ_LINKS_CONFIG.bindingName, 'VZLINKS_SERVICE');
  assert.equal(VZ_LINKS_CONFIG.workerServiceName, 'vzmail');
  assert.equal(VZ_LINKS_CONFIG.linksOrigin, 'https://links.vz.gay');
  assert.equal(VZ_LINKS_CONFIG.shortlinkDomain, 'imy.li');
});

test('validateLibraryShortlinkInput accepts canonical VZ Library HTTPS URLs and rejects external/unsafe URLs', () => {
  const valid = validateLibraryShortlinkInput({
    targetUrl: 'https://books.vz.gay/read/arsitektur-sistem-terdistribusi',
    customSlug: 'vz-buku-arsitektur',
    title: 'Arsitektur Sistem Terdistribusi',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.targetUrl, 'https://books.vz.gay/read/arsitektur-sistem-terdistribusi');
  assert.equal(valid.data?.customSlug, 'vz-buku-arsitektur');

  const validAlias = validateLibraryShortlinkInput({
    targetUrl: 'https://knowledge.vz.gay/science/dataset-kebugaran',
  });
  assert.equal(validAlias.ok, true);

  const externalRejected = validateLibraryShortlinkInput({
    targetUrl: 'https://evil.example.com/phish',
  });
  assert.equal(externalRejected.ok, false);
  assert.ok(externalRejected.errors.targetUrl);

  const httpRejected = validateLibraryShortlinkInput({
    targetUrl: 'http://library.vz.gay/books',
  });
  assert.equal(httpRejected.ok, false);
  assert.ok(httpRejected.errors.targetUrl);

  const badSlugRejected = validateLibraryShortlinkInput({
    targetUrl: 'https://library.vz.gay/books',
    customSlug: '../bad slug!',
  });
  assert.equal(badSlugRejected.ok, false);
  assert.ok(badSlugRejected.errors.customSlug);
});

test('buildVzLinksForwardHeaders sets canonical Origin/Referer, optional ecosystem key, and valid Bearer token only', () => {
  const headers = buildVzLinksForwardHeaders({
    callerHost: 'manga.vz.gay',
    ecosystemApiKey: 'secret-key-123',
    authorizationHeader: 'Bearer jwt-token-abc',
    clientIp: '203.0.113.10',
  });
  assert.equal(headers.get('Origin'), 'https://manga.vz.gay');
  assert.equal(headers.get('Referer'), 'https://manga.vz.gay/');
  assert.equal(headers.get('X-VZ-Ecosystem-Key'), 'secret-key-123');
  assert.equal(headers.get('Authorization'), 'Bearer jwt-token-abc');
  assert.equal(headers.get('CF-Connecting-IP'), '203.0.113.10');

  const ignoredAuth = buildVzLinksForwardHeaders({
    callerHost: 'library.vz.gay',
    authorizationHeader: 'Basic invalid-non-bearer',
  });
  assert.equal(ignoredAuth.get('Authorization'), null);
});

test('createVzLibraryShortlink dispatches through VZLINKS_SERVICE binding with zero-egress transport', async () => {
  let capturedUrl = '';
  let capturedOrigin = '';
  let capturedBody = '';

  const mockBinding: ServiceFetcherLike = {
    async fetch(input) {
      const req = input instanceof Request ? input : new Request(input);
      capturedUrl = req.url;
      capturedOrigin = req.headers.get('Origin') || '';
      capturedBody = await req.text();
      return Response.json({
        ok: true,
        shortlink: {
          slug: 'buku-vz-01',
          shortUrl: 'https://imy.li/buku-vz-01',
        },
      });
    },
  };

  const result = await createVzLibraryShortlink({
    payload: {
      targetUrl: 'https://books.vz.gay/books/arsitektur',
      customSlug: 'buku-vz-01',
      title: 'Buku Arsitektur',
    },
    callerHost: 'books.vz.gay',
    serviceBinding: mockBinding,
  });

  assert.equal(result.ok, true);
  assert.equal(result.transport, 'service-binding');
  assert.equal(result.shortUrl, 'https://imy.li/buku-vz-01');
  assert.equal(result.slug, 'buku-vz-01');
  assert.equal(capturedUrl, 'https://links.vz.gay/api/links/shortlinks');
  assert.equal(capturedOrigin, 'https://books.vz.gay');
  assert.ok(capturedBody.includes('https://books.vz.gay/books/arsitektur'));
});
