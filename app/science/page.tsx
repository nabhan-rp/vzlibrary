import type { Metadata } from 'next';
import { LibraryShell } from '@/components/LibraryShell';
import { ScienceAppView } from '@/components/ScienceAppView';
import { PORTAL_BRANDS } from '@/lib/hostRouter';

const brand = PORTAL_BRANDS['science.vz.gay'];

export const metadata: Metadata = {
  title: brand.pageTitle.id,
  description: brand.seoDescription.id,
  alternates: { canonical: brand.canonicalUrl },
};

export default function SciencePage() {
  return (
    <LibraryShell activeSubApp="science">
      <ScienceAppView />
    </LibraryShell>
  );
}
