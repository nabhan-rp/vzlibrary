import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { LibraryShell } from '@/components/LibraryShell';
import { SubmitCompatView } from '@/components/SubmitCompatView';

export const metadata: Metadata = {
  title: 'Publikasi Karya & Integrasi VZ Desk / VZ Builder — VZ Library',
  description:
    'Kirim buku, komik, manga, dan dataset riset ke VZ Library, impor naskah Markdown + YAML dari VZ Desk, atau hasilkan widget sematan untuk VZ Builder dan Go-Blog.',
  alternates: { canonical: 'https://library.vz.gay/submit' },
};

export default function SubmitPage() {
  return (
    <LibraryShell activeSubApp="hub">
      <Suspense
        fallback={
          <div className="mx-auto max-w-[1000px] px-4 py-12 sm:px-6">
            <div className="h-8 w-64 rounded-lg bg-slate-200 dark:bg-[#191E28] animate-pulse" />
          </div>
        }
      >
        <SubmitCompatView />
      </Suspense>
    </LibraryShell>
  );
}
