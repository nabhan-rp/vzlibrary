import type { MetadataRoute } from 'next';
import { SEED_LIBRARY_ITEMS } from '@/lib/catalogData';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const baseRoutes: MetadataRoute.Sitemap = [
    {
      url: 'https://library.vz.gay/',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: 'https://books.vz.gay/',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: 'https://comic.vz.gay/',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: 'https://manga.vz.gay/',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: 'https://science.vz.gay/',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: 'https://knowledge.vz.gay/',
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: 'https://library.vz.gay/submit',
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: 'https://library.vz.gay/llms.txt',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: 'https://library.vz.gay/llms-full.txt',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: 'https://library.vz.gay/llvm.txt',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.6,
    },
    {
      url: 'https://library.vz.gay/llvm-full.txt',
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.6,
    },
  ];

  const catalogRoutes: MetadataRoute.Sitemap = SEED_LIBRARY_ITEMS.map((item) => ({
    url: `https://${item.category}.vz.gay/${item.slug}`,
    lastModified: new Date(item.createdAt),
    changeFrequency: 'weekly',
    priority: 0.75,
  }));

  return [...baseRoutes, ...catalogRoutes];
}
