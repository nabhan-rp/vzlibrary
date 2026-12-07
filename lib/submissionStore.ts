import { SEED_LIBRARY_ITEMS } from './catalogData';
import type { LibraryItem } from './types';

/**
 * Edge-safe in-memory catalog store backed by deterministic seed data.
 * On Cloudflare Workers deployments, `cloudflare/worker-library.ts` & `lib/d1Router.ts`
 * bind 5 modular Cloudflare D1 databases (`LIBRARY_DB` master + `DB_BOOKS`, `DB_COMIC`,
 * `DB_MANGA`, `DB_SCIENCE`) with optional KV (`LIBRARY_CACHE_KV`) & R2 (`LIBRARY_ASSETS_R2`).
 */
const globalStore = globalThis as typeof globalThis & {
  __VZ_LIBRARY_SUBMISSIONS__?: LibraryItem[];
};

function getSubmissionBucket(): LibraryItem[] {
  if (!globalStore.__VZ_LIBRARY_SUBMISSIONS__) {
    globalStore.__VZ_LIBRARY_SUBMISSIONS__ = [];
  }
  return globalStore.__VZ_LIBRARY_SUBMISSIONS__;
}

export function getAllCatalogItems(): LibraryItem[] {
  const submitted = getSubmissionBucket();
  const seen = new Set<string>();
  const merged: LibraryItem[] = [];

  for (const item of [...submitted, ...SEED_LIBRARY_ITEMS]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function addSubmittedItem(item: LibraryItem): LibraryItem {
  const bucket = getSubmissionBucket();
  const filtered = bucket.filter((existing) => existing.id !== item.id && existing.slug !== item.slug);
  globalStore.__VZ_LIBRARY_SUBMISSIONS__ = [item, ...filtered].slice(0, 60);
  return item;
}

export function findCatalogItemBySlug(slug: string): LibraryItem | undefined {
  return getAllCatalogItems().find((item) => item.slug === slug || item.id === slug);
}
