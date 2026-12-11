import type { D1DatabaseLike } from './d1Router';
import type { ServiceFetcherLike } from './vzLinksClient';

export interface VzLibraryCloudflareEnv extends Record<string, unknown> {
  // 5-Database Modular Cloudflare D1 Bindings
  LIBRARY_DB?: D1DatabaseLike;
  DB_BOOKS?: D1DatabaseLike;
  DB_COMIC?: D1DatabaseLike;
  DB_MANGA?: D1DatabaseLike;
  DB_SCIENCE?: D1DatabaseLike;
  // Ecosystem Worker-to-Worker Service Bindings
  VZACCOUNTS?: ServiceFetcherLike;
  VZDESK_SERVICE?: ServiceFetcherLike;
  VZBUILDER_SERVICE?: ServiceFetcherLike;
  VZLINKS_SERVICE?: ServiceFetcherLike;
  // OIDC & Internal RPC Config/Secrets
  VZ_ACCOUNTS_ISSUER?: string;
  VZ_MYACCOUNT_URL?: string;
  VZ_OIDC_CLIENT_ID?: string;
  VZ_OIDC_CLIENT_SECRET?: string;
  INTERNAL_RPC_SECRET?: string;
  SESSION_SECRET?: string;
  VZ_ECOSYSTEM_API_KEY?: string;
}

const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

/**
 * Safely extracts Cloudflare Workers bindings when running on `@opennextjs/cloudflare`.
 * Falls back cleanly to process.env values in local Node.js / preview runtimes.
 */
export function getCloudflareEnv(): VzLibraryCloudflareEnv {
  const g = globalThis as Record<string | symbol, unknown>;
  const ctx = g[CLOUDFLARE_CONTEXT_SYMBOL] as
    | { env?: VzLibraryCloudflareEnv }
    | undefined;

  if (ctx && ctx.env && typeof ctx.env === 'object') {
    return ctx.env;
  }

  return {};
}

export function readRuntimeEnvVar(
  key: keyof VzLibraryCloudflareEnv,
  explicitEnv?: Partial<VzLibraryCloudflareEnv> | null,
): string {
  const fromExplicit = explicitEnv?.[key];
  if (typeof fromExplicit === 'string' && fromExplicit.trim().length > 0) {
    return fromExplicit.trim();
  }

  const cfEnv = getCloudflareEnv();
  const fromCf = cfEnv[key];
  if (typeof fromCf === 'string' && fromCf.trim().length > 0) {
    return fromCf.trim();
  }

  const fromProcess = typeof process !== 'undefined' ? process.env?.[String(key)] : undefined;
  if (typeof fromProcess === 'string' && fromProcess.trim().length > 0) {
    return fromProcess.trim();
  }

  return '';
}
