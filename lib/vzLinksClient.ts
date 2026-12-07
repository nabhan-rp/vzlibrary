import type { PortalHost, ValidationResult } from './types';

export interface ServiceFetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface VzLinksShortlinkInput {
  targetUrl: string;
  customSlug?: string;
  title?: string;
}

export interface ValidatedShortlinkPayload {
  targetUrl: string;
  customSlug?: string;
  title?: string;
}

export interface VzLinksCreateResult {
  ok: boolean;
  status: number;
  transport: 'service-binding' | 'https-fallback';
  shortUrl?: string;
  slug?: string;
  targetUrl?: string;
  raw?: Record<string, unknown>;
  error?: string;
}

export const VZ_LINKS_CONFIG = {
  bindingName: 'VZLINKS_SERVICE',
  workerServiceName: 'vzmail',
  linksOrigin: 'https://links.vz.gay',
  shortlinkDomain: 'imy.li',
  shortlinksEndpointPath: '/api/links/shortlinks',
} as const;

const ALLOWED_LIBRARY_HOSTS = new Set<string>([
  'library.vz.gay',
  'books.vz.gay',
  'comic.vz.gay',
  'manga.vz.gay',
  'science.vz.gay',
  'knowledge.vz.gay',
]);

const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{1,47}$/i;

function sanitizeSingleLine(value: string, maxLength: number): string {
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLength);
}

/**
 * Validates shortlink creation payloads strictly to prevent open-relay abuse.
 * Only HTTPS URLs targeting canonical VZ Library hosts are accepted.
 */
export function validateLibraryShortlinkInput(
  raw: Partial<VzLinksShortlinkInput> | null | undefined,
): ValidationResult<ValidatedShortlinkPayload> {
  const errors: Record<string, string> = {};

  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      errors: { payload: 'Payload shortlink tidak valid.' },
    };
  }

  const rawTarget = typeof raw.targetUrl === 'string' ? raw.targetUrl.trim() : '';
  let normalizedUrl = '';
  if (!rawTarget) {
    errors.targetUrl = 'URL target wajib diisi.';
  } else if (rawTarget.length > 1024) {
    errors.targetUrl = 'URL target melebihi batas 1024 karakter.';
  } else {
    try {
      const parsed = new URL(rawTarget);
      if (parsed.protocol !== 'https:') {
        errors.targetUrl = 'URL target harus menggunakan protokol HTTPS.';
      } else if (!ALLOWED_LIBRARY_HOSTS.has(parsed.hostname.toLowerCase())) {
        errors.targetUrl =
          'URL target harus berasal dari domain resmi VZ Library (library/books/comic/manga/science/knowledge.vz.gay).';
      } else {
        normalizedUrl = parsed.toString();
      }
    } catch {
      errors.targetUrl = 'Format URL target tidak valid.';
    }
  }

  let normalizedSlug: string | undefined;
  if (raw.customSlug !== undefined && raw.customSlug !== null && String(raw.customSlug).trim() !== '') {
    const slugCandidate = String(raw.customSlug).trim();
    if (!SLUG_PATTERN.test(slugCandidate)) {
      errors.customSlug = 'Slug kustom harus 2–48 karakter alfanumerik, strip (-), atau garis bawah (_).';
    } else {
      normalizedSlug = slugCandidate;
    }
  }

  let normalizedTitle: string | undefined;
  if (raw.title !== undefined && raw.title !== null && String(raw.title).trim() !== '') {
    normalizedTitle = sanitizeSingleLine(String(raw.title), 140);
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      targetUrl: normalizedUrl,
      ...(normalizedSlug ? { customSlug: normalizedSlug } : {}),
      ...(normalizedTitle ? { title: normalizedTitle } : {}),
    },
    errors: {},
  };
}

export function buildVzLinksForwardHeaders(options: {
  callerHost: PortalHost;
  ecosystemApiKey?: string;
  authorizationHeader?: string | null;
  clientIp?: string | null;
}): Headers {
  const headers = new Headers();
  const origin = `https://${options.callerHost}`;
  headers.set('Content-Type', 'application/json');
  headers.set('Accept', 'application/json');
  headers.set('Origin', origin);
  headers.set('Referer', `${origin}/`);

  if (options.ecosystemApiKey && options.ecosystemApiKey.trim().length > 0) {
    headers.set('X-VZ-Ecosystem-Key', options.ecosystemApiKey.trim());
  }

  if (options.authorizationHeader && /^bearer\s+\S+/i.test(options.authorizationHeader.trim())) {
    headers.set('Authorization', options.authorizationHeader.trim());
  }

  if (options.clientIp && options.clientIp.trim().length > 0) {
    headers.set('CF-Connecting-IP', sanitizeSingleLine(options.clientIp, 64));
  }

  return headers;
}

/**
 * Dispatches shortlink creation to VZ Links (`links.vz.gay` / `imy.li`).
 * Prefers zero-egress Cloudflare Worker-to-Worker Service Binding (`VZLINKS_SERVICE` -> `vzmail`)
 * when available, falling back to HTTPS fetch outside Workers.
 */
export async function createVzLibraryShortlink(options: {
  payload: ValidatedShortlinkPayload;
  callerHost: PortalHost;
  serviceBinding?: ServiceFetcherLike;
  linksOrigin?: string;
  shortlinkDomain?: string;
  ecosystemApiKey?: string;
  authorizationHeader?: string | null;
  clientIp?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<VzLinksCreateResult> {
  const originBase = (options.linksOrigin || VZ_LINKS_CONFIG.linksOrigin).replace(/\/+$/, '');
  const shortDomain = (options.shortlinkDomain || VZ_LINKS_CONFIG.shortlinkDomain).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const endpointUrl = `${originBase}${VZ_LINKS_CONFIG.shortlinksEndpointPath}`;

  const headers = buildVzLinksForwardHeaders({
    callerHost: options.callerHost,
    ecosystemApiKey: options.ecosystemApiKey,
    authorizationHeader: options.authorizationHeader,
    clientIp: options.clientIp,
  });

  const requestInit: RequestInit = {
    method: 'POST',
    headers,
    body: JSON.stringify(options.payload),
  };

  const useBinding = Boolean(options.serviceBinding);
  const transport: VzLinksCreateResult['transport'] = useBinding
    ? 'service-binding'
    : 'https-fallback';

  try {
    const upstream = options.serviceBinding
      ? await options.serviceBinding.fetch(new Request(endpointUrl, requestInit))
      : await (options.fetchImpl ?? fetch)(endpointUrl, requestInit);

    const parsed = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
    if (!upstream.ok || !parsed || parsed.ok === false) {
      return {
        ok: false,
        status: upstream.status || 502,
        transport,
        raw: parsed ?? undefined,
        error:
          (parsed && typeof parsed.error === 'string' && parsed.error) ||
          'Gagal membuat shortlink melalui layanan VZ Links (links.vz.gay).',
      };
    }

    const linkObj =
      parsed.shortlink && typeof parsed.shortlink === 'object'
        ? (parsed.shortlink as Record<string, unknown>)
        : parsed;

    const slug =
      typeof linkObj.slug === 'string'
        ? linkObj.slug
        : typeof parsed.slug === 'string'
          ? parsed.slug
          : undefined;

    const shortUrl =
      typeof linkObj.shortUrl === 'string'
        ? linkObj.shortUrl
        : typeof parsed.shortUrl === 'string'
          ? parsed.shortUrl
          : slug
            ? `https://${shortDomain}/${slug}`
            : undefined;

    return {
      ok: true,
      status: upstream.status || 200,
      transport,
      shortUrl,
      slug,
      targetUrl: options.payload.targetUrl,
      raw: parsed,
    };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      transport,
      error:
        error instanceof Error
          ? error.message
          : 'Koneksi ke layanan VZ Links (vzmail) gagal.',
    };
  }
}
