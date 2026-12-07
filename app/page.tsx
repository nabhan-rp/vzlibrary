import type { Metadata } from 'next';
import { HubPortalView } from '@/components/HubPortalView';
import { LibraryShell } from '@/components/LibraryShell';
import { PORTAL_BRANDS } from '@/lib/hostRouter';

const brand = PORTAL_BRANDS['library.vz.gay'];

export const metadata: Metadata = {
  title: brand.pageTitle.id,
  description: brand.seoDescription.id,
  alternates: { canonical: brand.canonicalUrl },
};

export default function HomePage() {
  return (
    <LibraryShell activeSubApp="hub">
      <HubPortalView />
    </LibraryShell>
  );
}
