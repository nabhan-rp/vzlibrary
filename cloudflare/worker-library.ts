/**
 * Unified Multi-Host Cloudflare Worker for VZ Library Ecosystem (OpenNext + Edge):
 * Serves 6 canonical hosts in 1 Worker deployment:
 * - library.vz.gay  -> VZ Library All-in-One Hub
 * - books.vz.gay    -> VZ Books
 * - comic.vz.gay    -> VZ Comic
 * - manga.vz.gay    -> VZ Manga
 * - science.vz.gay  -> VZ Science & Knowledge
 * - knowledge.vz.gay -> VZ Science & Knowledge (Official Alias)
 *
 * VZ Journal (journal.vz.gay) runs OJS/PHP on separate cPanel hosting and is linked externally.
 */
import openNextWorker from '../.open-next/worker.js';
import {
  type D1DatabaseLike,
  ensureShardSchema,
  extractLibraryD1Bindings,
  getBindingNameForShard,
  getLibraryD1Topology,
  getShardDatabase,
  resolveLibraryShardForSubApp,
} from '../lib/d1Router';
import { normalizeHostname, resolveLibraryHost } from '../lib/hostRouter';
import { handleInternalUserSummaryRequest } from '../lib/userSummary';
import {
  createVzLibraryShortlink,
  type ServiceFetcherLike,
  validateLibraryShortlinkInput,
  VZ_LINKS_CONFIG,
  type VzLinksShortlinkInput,
} from '../lib/vzLinksClient';

interface FetcherLike extends ServiceFetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface KvNamespaceLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface R2BucketLike {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<unknown>;
}

interface WorkerExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?: () => void;
}

interface WorkerEnv extends Record<string, unknown> {
  ASSETS?: FetcherLike;
  WORKER_SELF_REFERENCE?: FetcherLike;
  // 5-Database Modular Cloudflare D1 Bindings (Greenfield · 1 Layanan = 1 DB)
  LIBRARY_DB?: D1DatabaseLike;
  DB_BOOKS?: D1DatabaseLike;
  DB_COMIC?: D1DatabaseLike;
  DB_MANGA?: D1DatabaseLike;
  DB_SCIENCE?: D1DatabaseLike;
  // Edge Cache KV & R2 Assets
  LIBRARY_CACHE_KV?: KvNamespaceLike;
  LIBRARY_ASSETS_R2?: R2BucketLike;
  // Worker-to-Worker Service Bindings (1 akun Cloudflare yang sama)
  VZACCOUNTS?: FetcherLike;
  VZDESK_SERVICE?: FetcherLike;
  VZBUILDER_SERVICE?: FetcherLike;
  /** VZ Links (links.vz.gay · imy.li) backed by 2-in-1 Worker `vzmail` */
  VZLINKS_SERVICE?: FetcherLike;
  VZ_ACCOUNTS_ISSUER?: string;
  VZ_MYACCOUNT_URL?: string;
  VZ_OIDC_CLIENT_ID?: string;
  VZ_OIDC_CLIENT_SECRET?: string;
  INTERNAL_RPC_SECRET?: string;
  SESSION_SECRET?: string;
  VZ_LINKS_ORIGIN?: string;
  VZ_SHORTLINK_DOMAIN?: string;
  VZ_ECOSYSTEM_API_KEY?: string;
}

const workerHandler = {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: WorkerExecutionContextLike,
  ): Promise<Response> {
    const incomingUrl = new URL(request.url);
    const rawHost =
      request.headers.get('x-original-host') ||
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      incomingUrl.hostname;

    const normalizedHost = normalizeHostname(rawHost);
    const brand = resolveLibraryHost(normalizedHost);

    // Strictly Read-Only Internal Summary RPC for `myaccount.vz.gay` (`vzdashboard`)
    if (incomingUrl.pathname === '/internal/v1/user-summary') {
      return handleInternalUserSummaryRequest(request, env);
    }

    // Direct Worker-to-Worker bridge for VZ Links (`VZLINKS_SERVICE` -> `vzmail`)
    if (incomingUrl.pathname === '/api/compat/vzlinks') {
      if (request.method === 'GET') {
        return Response.json(
          {
            ok: true,
            binding: VZ_LINKS_CONFIG.bindingName,
            service: VZ_LINKS_CONFIG.workerServiceName,
            bound: Boolean(env.VZLINKS_SERVICE),
            transport: env.VZLINKS_SERVICE ? 'service-binding' : 'https-fallback',
            linksOrigin: env.VZ_LINKS_ORIGIN || VZ_LINKS_CONFIG.linksOrigin,
            shortlinkDomain: env.VZ_SHORTLINK_DOMAIN || VZ_LINKS_CONFIG.shortlinkDomain,
          },
          {
            headers: {
              'X-VZ-Portal-Host': brand.host,
              'X-VZ-Links-Transport': env.VZLINKS_SERVICE ? 'service-binding' : 'https-fallback',
            },
          },
        );
      }

      if (request.method === 'POST') {
        const body = (await request.json().catch(() => null)) as Partial<VzLinksShortlinkInput> | null;
        const validated = validateLibraryShortlinkInput(body);
        if (!validated.ok || !validated.data) {
          return Response.json(
            { ok: false, errors: validated.errors },
            { status: 400 },
          );
        }

        const result = await createVzLibraryShortlink({
          payload: validated.data,
          callerHost: brand.host,
          serviceBinding: env.VZLINKS_SERVICE,
          linksOrigin: env.VZ_LINKS_ORIGIN,
          shortlinkDomain: env.VZ_SHORTLINK_DOMAIN,
          ecosystemApiKey: env.VZ_ECOSYSTEM_API_KEY,
          authorizationHeader: request.headers.get('Authorization'),
          clientIp: request.headers.get('CF-Connecting-IP'),
        });

        return Response.json(result, {
          status: result.status,
          headers: {
            'X-VZ-Portal-Host': brand.host,
            'X-VZ-Links-Transport': result.transport,
          },
        });
      }
    }

    // Resolve dedicated modular D1 shard for this host (1 sub-app = 1 dedicated D1 DB)
    const d1Bindings = extractLibraryD1Bindings(env);
    const shardRole = resolveLibraryShardForSubApp(brand.subApp);
    const shardBindingName = getBindingNameForShard(shardRole);
    const topology = getLibraryD1Topology(d1Bindings);

    // Lazy idempotent Auto-DDL per isolate for the active shard (+ master registry if bound)
    const activeShardDb = getShardDatabase(d1Bindings, shardRole);
    if (activeShardDb) {
      ctx.waitUntil(ensureShardSchema(activeShardDb, shardRole).catch(() => undefined));
    }
    if (shardRole !== 'master' && d1Bindings.master) {
      ctx.waitUntil(ensureShardSchema(d1Bindings.master, 'master').catch(() => undefined));
    }

    const forwardedHeaders = new Headers(request.headers);
    forwardedHeaders.set('x-vz-original-host', normalizedHost);
    forwardedHeaders.set('x-vz-portal-host', brand.host);
    forwardedHeaders.set('x-vz-portal-app', brand.subApp);
    forwardedHeaders.set('x-vz-d1-shard', shardBindingName);
    forwardedHeaders.set('x-vz-d1-mode', topology.mode);

    const forwardedRequest = new Request(request, {
      headers: forwardedHeaders,
    });

    const response = await openNextWorker.fetch(forwardedRequest, env, ctx);
    const outHeaders = new Headers(response.headers);
    outHeaders.set('X-VZ-Portal-Host', brand.host);
    outHeaders.set('X-VZ-Library-SubApp', brand.subApp);
    outHeaders.set('X-VZ-Library-D1-Shard', shardBindingName);
    outHeaders.set('X-VZ-Library-D1-Mode', topology.mode);

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: outHeaders,
    });
  },
};

export default workerHandler;
