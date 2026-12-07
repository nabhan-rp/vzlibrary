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

interface FetcherLike {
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
  // Optional Edge Cache KV & R2 Assets
  LIBRARY_CACHE_KV?: KvNamespaceLike;
  LIBRARY_ASSETS_R2?: R2BucketLike;
  // Optional Ecosystem Service Bindings
  VZDESK_SERVICE?: FetcherLike;
  VZBUILDER_SERVICE?: FetcherLike;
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
