import type { Metadata } from 'next';
import { CategoryCatalogView } from '@/components/CategoryCatalogView';
import { LibraryShell } from '@/components/LibraryShell';
import { PORTAL_BRANDS } from '@/lib/hostRouter';

const brand = PORTAL_BRANDS['books.vz.gay'];

export const metadata: Metadata = {
  title: brand.pageTitle.id,
  description: brand.seoDescription.id,
  alternates: { canonical: brand.canonicalUrl },
};

export default function BooksPage() {
  return (
    <LibraryShell activeSubApp="books">
      <CategoryCatalogView category="books" />
    </LibraryShell>
  );
}
