import type { Metadata } from 'next';
import { CategoryCatalogView } from '@/components/CategoryCatalogView';
import { LibraryShell } from '@/components/LibraryShell';
import { PORTAL_BRANDS } from '@/lib/hostRouter';

const brand = PORTAL_BRANDS['comic.vz.gay'];

export const metadata: Metadata = {
  title: brand.pageTitle.id,
  description: brand.seoDescription.id,
  alternates: { canonical: brand.canonicalUrl },
};

export default function ComicPage() {
  return (
    <LibraryShell activeSubApp="comic">
      <CategoryCatalogView category="comic" />
    </LibraryShell>
  );
}
