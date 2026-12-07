'use client';

import React from 'react';
import Link from 'next/link';
import { useLibrary } from './LibraryProvider';
import { resolveSubAppHref } from '@/lib/hostRouter';
import type { LibrarySubApp } from '@/lib/types';

interface PortalSubAppLinkProps {
  subApp: LibrarySubApp;
  className?: string;
  onClick?: () => void;
  title?: string;
  children: React.ReactNode;
}

/**
 * Host-aware navigation link across VZ Library Hub and its sub-applications.
 * Uses full cross-subdomain HTTPS URLs (`https://library.vz.gay/`, `https://books.vz.gay/`, etc.)
 * on production multi-host `*.vz.gay` domains so navigating back from a subdomain never loops,
 * while preserving fast relative Next.js `<Link>` routing on localhost & preview hosts.
 */
export function PortalSubAppLink({
  subApp,
  className,
  onClick,
  title,
  children,
}: PortalSubAppLinkProps) {
  const { activeHost, isMultiHostDomain } = useLibrary();
  const resolved = resolveSubAppHref(subApp, {
    currentHost: activeHost,
    isMultiHostDomain,
  });

  if (resolved.crossOrigin) {
    return (
      <a href={resolved.href} className={className} onClick={onClick} title={title}>
        {children}
      </a>
    );
  }

  return (
    <Link href={resolved.href} className={className} onClick={onClick} title={title}>
      {children}
    </Link>
  );
}
