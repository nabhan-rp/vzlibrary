import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/books', '/comic', '/manga', '/science', '/submit', '/llms.txt', '/llms-full.txt', '/llvm.txt', '/llvm-full.txt'],
      },
      {
        userAgent: ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended'],
        allow: ['/', '/llms.txt', '/llms-full.txt', '/llvm.txt', '/llvm-full.txt', '/api/catalog'],
      },
    ],
    sitemap: 'https://library.vz.gay/sitemap.xml',
    host: 'https://library.vz.gay',
  };
}
