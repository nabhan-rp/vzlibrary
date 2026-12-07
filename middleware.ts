import { NextResponse, type NextRequest } from 'next/server';
import { getRewritePathForHost, normalizeHostname, resolveLibraryHost } from './lib/hostRouter';

const AI_CRAWLER_ALIASES: Record<string, string> = {
  '/llms': '/llms.txt',
  '/llms-full': '/llms-full.txt',
  '/llvm': '/llvm.txt',
  '/llvm-full': '/llvm-full.txt',
};

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/images') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const rawIncomingHost =
    request.headers.get('x-vz-original-host') ||
    request.headers.get('x-original-host') ||
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    '';

  const rawHost =
    request.headers.get('x-vz-portal-host') ||
    rawIncomingHost ||
    'library.vz.gay';

  const normalizedHost = normalizeHostname(rawHost);
  const brand = resolveLibraryHost(normalizedHost);

  const requestHeaders = new Headers(request.headers);
  if (rawIncomingHost && !requestHeaders.get('x-vz-original-host')) {
    requestHeaders.set('x-vz-original-host', rawIncomingHost);
  }
  requestHeaders.set('x-vz-portal-host', brand.host);
  requestHeaders.set('x-vz-portal-app', brand.subApp);

  // Extensionless AI crawler path aliases matching vz.gay/public
  const aiAliasTarget = AI_CRAWLER_ALIASES[pathname];
  if (aiAliasTarget) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = aiAliasTarget;
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  // Multi-host root rewrite for books.vz.gay, comic.vz.gay, manga.vz.gay, science.vz.gay, knowledge.vz.gay
  const hostRewritePath = getRewritePathForHost(normalizedHost, pathname);
  if (hostRewritePath) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = hostRewritePath;
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|images/).*)'],
};
