'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Box, Search } from 'lucide-react';
import { BookReaderModal } from './BookReaderModal';
import { CoverArtwork } from './CoverArtwork';
import { Flipbook3DModal } from './Flipbook3DModal';
import { useLibrary } from './LibraryProvider';
import { PortalSubAppLink } from './PortalSubAppLink';
import { VisualReaderModal } from './VisualReaderModal';
import { getPortalBySubApp } from '@/lib/hostRouter';
import { filterCatalogItems } from '@/lib/libraryEngine';
import type { LibraryItem } from '@/lib/types';

export function CategoryCatalogView({ category }: { category: 'books' | 'comic' | 'manga' }) {
  const { lang, items, savedIds, toggleSaved, readingProgress } = useLibrary();
  const [query, setQuery] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('all');
  const [activeBook, setActiveBook] = useState<LibraryItem | null>(null);
  const [activeVisual, setActiveVisual] = useState<LibraryItem | null>(null);
  const [activeFlipbook, setActiveFlipbook] = useState<LibraryItem | null>(null);

  const brand = getPortalBySubApp(category);

  const categoryItems = useMemo(
    () => items.filter((item) => item.category === category),
    [items, category],
  );

  const availableFormats = useMemo(() => {
    const set = new Set<string>();
    for (const item of categoryItems) {
      for (const fmt of item.formats) set.add(fmt);
    }
    return ['all', ...Array.from(set)];
  }, [categoryItems]);

  const filteredItems = useMemo(
    () =>
      filterCatalogItems(categoryItems, {
        category,
        query,
        format: selectedFormat,
      }),
    [categoryItems, category, query, selectedFormat],
  );

  const handleOpen = (item: LibraryItem) => {
    if (category === 'books') {
      setActiveBook(item);
    } else {
      setActiveVisual(item);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6 sm:pt-10">
      {/* Breadcrumb Back to Hub */}
      <PortalSubAppLink
        subApp="hub"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{lang === 'id' ? 'Kembali ke Portal VZ Library' : 'Back to VZ Library Hub'}</span>
      </PortalSubAppLink>

      {/* Sub-App Editorial Header */}
      <div className="mt-5 flex flex-col gap-6 border-b border-slate-200 pb-8 dark:border-[#232732] lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {brand.host} · {brand.formatsSummary}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl text-balance">
            {brand.brandName}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {brand.seoDescription[lang]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/submit?category=${category}`}
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 whitespace-nowrap"
          >
            {lang === 'id' ? `Terbitkan ke ${brand.brandName}` : `Publish to ${brand.brandName}`}
          </Link>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor={`search-${category}`} className="sr-only">
            {lang === 'id' ? `Cari di ${brand.brandName}` : `Search ${brand.brandName}`}
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id={`search-${category}`}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'id'
                ? `Cari judul, penulis, atau subjek di ${brand.brandName}...`
                : `Search title, creator, or subject in ${brand.brandName}...`
            }
            className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#13161C] dark:text-white"
          />
        </div>

        <div
          role="group"
          aria-label={lang === 'id' ? 'Filter format berkas' : 'Filter file format'}
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#13161C]"
        >
          {availableFormats.map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setSelectedFormat(fmt)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedFormat === fmt
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {fmt === 'all' ? (lang === 'id' ? 'Semua Format' : 'All Formats') : fmt}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Hint for Manga RTL */}
      {category === 'manga' && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-300">
          {lang === 'id'
            ? 'Pembaca VZ Manga aktif dengan arah baca Kanan-ke-Kiri (RTL) bawaan serta tombol ganti instan ke mode Gulir Vertikal. Gunakan tombol panah kiri (←) untuk halaman berikutnya.'
            : 'VZ Manga Reader defaults to Right-to-Left (RTL) page navigation with an instant toggle to Vertical Scroll mode. Use Left Arrow (←) to advance pages.'}
        </div>
      )}

      {/* Catalog Grid */}
      {filteredItems.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#232732] dark:bg-[#13161C]">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            {lang === 'id' ? 'Belum ada karya yang sesuai filter.' : 'No titles match your filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedFormat('all');
            }}
            className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300"
          >
            {lang === 'id' ? 'Tampilkan Semua' : 'Show All'}
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item, idx) => {
            const isSaved = savedIds.has(item.id);
            const progress = readingProgress[item.id] ?? 0;
            return (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#232732] dark:bg-[#13161C]"
              >
                <CoverArtwork item={item} aspectClass="aspect-[3/4]" priority={idx === 0} />
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.formats.join(' · ')} · <span className="tabular-nums">{item.pageCount} hal</span>
                    </p>
                    <h2 className="mt-1.5 font-display text-lg font-semibold leading-snug text-slate-900 dark:text-white">
                      {item.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {item.author} · {item.year}
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.summary[lang]}
                    </p>
                    {item.isbnOrDoi && (
                      <p className="mt-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.isbnOrDoi}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-[#1E232E]">
                    {progress > 0 && (
                      <div className="mb-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{lang === 'id' ? 'Progres baca' : 'Reading progress'}</span>
                        <span className="font-mono tabular-nums">{progress}%</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpen(item)}
                        className="flex-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap"
                      >
                        {category === 'books'
                          ? lang === 'id'
                            ? 'Buka Ruang Baca'
                            : 'Open Book Reader'
                          : category === 'manga'
                            ? lang === 'id'
                              ? 'Baca Manga (RTL)'
                              : 'Read Manga (RTL)'
                            : lang === 'id'
                              ? 'Baca Komik'
                              : 'Read Comic'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveFlipbook(item)}
                        aria-label={`Buka '${item.title}' di Flipbook 3D`}
                        title={lang === 'id' ? 'Buka di Studio Flipbook 3D' : 'Open in 3D Flipbook Studio'}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 hover:border-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300 whitespace-nowrap"
                      >
                        <Box className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Flipbook 3D</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSaved(item.id)}
                        aria-label={
                          isSaved
                            ? `Hapus '${item.title}' dari rak`
                            : `Simpan '${item.title}' ke rak`
                        }
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          isSaved
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-400'
                        }`}
                      >
                        <Bookmark className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BookReaderModal
        item={activeBook}
        onClose={() => setActiveBook(null)}
        onOpenFlipbook3D={(it) => {
          setActiveBook(null);
          setActiveFlipbook(it);
        }}
      />
      <VisualReaderModal
        item={activeVisual}
        onClose={() => setActiveVisual(null)}
        onOpenFlipbook3D={(it) => {
          setActiveVisual(null);
          setActiveFlipbook(it);
        }}
      />
      <Flipbook3DModal
        item={activeFlipbook}
        onClose={() => setActiveFlipbook(null)}
        onSwitchClassic={(it) => {
          setActiveFlipbook(null);
          handleOpen(it);
        }}
      />
    </div>
  );
}
