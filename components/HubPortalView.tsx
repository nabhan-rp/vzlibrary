'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Atom,
  BookMarked,
  BookOpen,
  Bookmark,
  Box,
  FileText,
  Layers,
  Search,
} from 'lucide-react';
import { BookReaderModal } from './BookReaderModal';
import { CoverArtwork } from './CoverArtwork';
import { Flipbook3DModal } from './Flipbook3DModal';
import { useLibrary } from './LibraryProvider';
import { PortalSubAppLink } from './PortalSubAppLink';
import { VisualReaderModal } from './VisualReaderModal';
import { HERO_BANNER_IMAGE } from '@/lib/catalogData';
import { VZ_ECOSYSTEM_LINKS, VZ_JOURNAL_EXTERNAL } from '@/lib/hostRouter';
import { filterCatalogItems } from '@/lib/libraryEngine';
import type { CatalogCategory, LibraryItem } from '@/lib/types';

type FilterTab = 'all' | CatalogCategory | 'saved';

export function HubPortalView() {
  const { lang, items, savedIds, toggleSaved, readingProgress } = useLibrary();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [activeBook, setActiveBook] = useState<LibraryItem | null>(null);
  const [activeVisual, setActiveVisual] = useState<LibraryItem | null>(null);
  const [activeFlipbook, setActiveFlipbook] = useState<LibraryItem | null>(null);

  const filteredItems = useMemo(
    () =>
      filterCatalogItems(items, {
        category: activeTab,
        query: searchQuery,
        savedIds,
      }),
    [items, activeTab, searchQuery, savedIds],
  );

  const counts = useMemo(() => {
    const map = { books: 0, comic: 0, manga: 0, science: 0 };
    for (const item of items) {
      map[item.category] += 1;
    }
    return map;
  }, [items]);

  const handleOpenItem = (item: LibraryItem) => {
    if (item.category === 'comic' || item.category === 'manga') {
      setActiveVisual(item);
    } else {
      setActiveBook(item);
    }
  };

  const portalPillars: Array<{
    id: CatalogCategory;
    href: string;
    name: string;
    host: string;
    count: number;
    formats: string;
    desc: string;
    icon: typeof BookOpen;
  }> = [
    {
      id: 'books',
      href: '/books',
      name: 'VZ Books',
      host: 'books.vz.gay',
      count: counts.books,
      formats: 'EPUB · PDF · MD',
      desc:
        lang === 'id'
          ? 'Katalog monograf, buku digital, resensi, dan ruang baca terstruktur.'
          : 'Structured monographs, digital books, reviews, and editorial reading room.',
      icon: BookOpen,
    },
    {
      id: 'comic',
      href: '/comic',
      name: 'VZ Comic',
      host: 'comic.vz.gay',
      count: counts.comic,
      formats: 'WebP/AVIF · CBZ · PDF',
      desc:
        lang === 'id'
          ? 'Pustaka komik digital independen dan seri grafis lintas genre.'
          : 'Independent digital comics and graphic series with paged and strip viewers.',
      icon: Layers,
    },
    {
      id: 'manga',
      href: '/manga',
      name: 'VZ Manga',
      host: 'manga.vz.gay',
      count: counts.manga,
      formats: 'RTL Pages · Vertical · CBZ',
      desc:
        lang === 'id'
          ? 'Direktori & pembaca manga dengan navigasi Kanan-ke-Kiri (RTL) dan gulir vertikal.'
          : 'Digital manga catalog and reader supporting Right-to-Left (RTL) and vertical scroll.',
      icon: BookMarked,
    },
    {
      id: 'science',
      href: '/science',
      name: 'VZ Science & Knowledge',
      host: 'science.vz.gay · knowledge.vz.gay',
      count: counts.science,
      formats: 'PDF · CSV/XLSX · BibTeX',
      desc:
        lang === 'id'
          ? 'Riset terbuka, pratinjau dataset, generator sitasi, dan Kelas Kepenulisan.'
          : 'Open science papers, inspectable CSV/XLSX datasets, citations, and writing classes.',
      icon: Atom,
    },
  ];

  const filterTabs: Array<{ id: FilterTab; label: string }> = [
    { id: 'all', label: lang === 'id' ? `Semua (${items.length})` : `All (${items.length})` },
    { id: 'books', label: `Books (${counts.books})` },
    { id: 'comic', label: `Comic (${counts.comic})` },
    { id: 'manga', label: `Manga (${counts.manga})` },
    { id: 'science', label: `Science (${counts.science})` },
    {
      id: 'saved',
      label: lang === 'id' ? `Rak Saya (${savedIds.size})` : `Saved (${savedIds.size})`,
    },
  ];

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-10 sm:px-6 sm:pt-12">
      {/* 2-Column Editorial Hero (items-stretch) */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              library.vz.gay · {lang === 'id' ? 'Portal All-in-One Ekosistem vz.gay' : 'All-in-One vz.gay Ecosystem Hub'}
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl text-balance leading-[1.12]">
              {lang === 'id'
                ? 'Perpustakaan digital terbuka untuk buku, komik, manga, dan sains.'
                : 'An open digital library for books, comics, manga, and scientific knowledge.'}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Satu ruang baca lintas format yang menghubungkan VZ Books, VZ Comic, VZ Manga, dan VZ Science & Knowledge dalam satu monorepo Edge—terhubung langsung dengan publikasi VZ Desk dan sematan VZ Builder.'
                : 'A unified multi-format reading hub uniting VZ Books, VZ Comic, VZ Manga, and VZ Science & Knowledge in one Edge monorepo—natively compatible with VZ Desk manuscripts and VZ Builder embeds.'}
            </p>

            {/* Unified Search Input */}
            <div className="mt-7 max-w-xl">
              <label htmlFor="hub-catalog-search" className="sr-only">
                {lang === 'id' ? 'Cari judul, penulis, ISBN, DOI, atau subjek' : 'Search titles, authors, ISBN, DOI, or subjects'}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="hub-catalog-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'id'
                      ? 'Cari judul buku, komik, manga, dataset, penulis, atau DOI...'
                      : 'Search books, comics, manga, datasets, authors, or DOI...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-[#232732] dark:bg-[#13161C] dark:text-white dark:placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="#katalog-lintas-format"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              <span>{lang === 'id' ? 'Jelajahi Katalog' : 'Explore Catalog'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <Link
              href="/submit"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#191E28] whitespace-nowrap"
            >
              <span>{lang === 'id' ? 'Impor dari VZ Desk' : 'Import from VZ Desk'}</span>
            </Link>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="relative aspect-[16/10] lg:aspect-auto overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] lg:col-span-5 min-h-[260px]"
        >
          <Image
            src={HERO_BANNER_IMAGE}
            alt={
              lang === 'id'
                ? 'Ruang baca digital modern VZ Library dengan rak kayu dan pencahayaan alami'
                : 'VZ Library modern sunlit reading hall with oak shelves and natural daylight'
            }
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 42vw"
            referrerPolicy="no-referrer"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/35 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <p className="font-mono text-[11px] text-white/80">
              {lang === 'id' ? 'KOLEKSI TERBUKA' : 'OPEN ARCHIVE'} · <span className="tabular-nums">{items.length}</span>{' '}
              {lang === 'id' ? 'KARYA AKTIF' : 'ACTIVE WORKS'}
            </p>
            <p className="mt-1 text-sm font-medium text-white/95">
              EPUB · PDF · CBZ · WebP/AVIF · CSV/XLSX · BibTeX
            </p>
          </div>
        </motion.div>
      </section>

      {/* 5-Pillar Sub-App Portal Directory (4 Internal Sub-Apps + 1 External VZ Journal OJS) */}
      <section aria-labelledby="portal-subapps-heading" className="mt-14">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="portal-subapps-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {lang === 'id' ? 'Sub-Aplikasi VZ Library' : 'VZ Library Sub-Applications'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Masuk ke ruang baca khusus setiap format atau buka tautan VZ Journal berbasis OJS.'
                : 'Enter a dedicated reading space for each format or open the external OJS VZ Journal portal.'}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {portalPillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <PortalSubAppLink
                key={pillar.id}
                subApp={pillar.id}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-400 dark:border-[#232732] dark:bg-[#13161C] dark:hover:border-slate-500"
              >
                <div>
                  <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {pillar.count} {lang === 'id' ? 'karya' : 'items'}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400">
                    {pillar.name}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {pillar.host}
                  </p>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {pillar.desc}
                  </p>
                </div>
                <p className="mt-4 border-t border-slate-100 pt-3 font-mono text-[11px] text-slate-500 dark:border-[#1E232E] dark:text-slate-400">
                  {pillar.formats}
                </p>
              </PortalSubAppLink>
            );
          })}

          {/* VZ Journal — External OJS Link (Open in New Tab Only, Coming Soon) */}
          <a
            href={VZ_JOURNAL_EXTERNAL.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 transition-colors hover:border-slate-500 dark:border-[#2E3545] dark:bg-[#101319] dark:hover:border-slate-400"
          >
            <div>
              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <FileText className="h-5 w-5" aria-hidden="true" />
                <ArrowUpRight className="h-4 w-4 text-slate-500 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                {VZ_JOURNAL_EXTERNAL.brandName}
              </h3>
              <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {VZ_JOURNAL_EXTERNAL.domain}
              </p>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {VZ_JOURNAL_EXTERNAL.description[lang]}
              </p>
            </div>
            <p className="mt-4 border-t border-slate-200/80 pt-3 font-mono text-[11px] text-amber-800 dark:border-[#232732] dark:text-amber-400">
              {VZ_JOURNAL_EXTERNAL.statusLabel[lang]}
            </p>
          </a>
        </div>
      </section>

      {/* Interactive Cross-Format Catalog */}
      <section id="katalog-lintas-format" aria-labelledby="catalog-heading" className="mt-16">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-[#232732] md:flex-row md:items-end md:justify-between">
          <div>
            <h2
              id="catalog-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {lang === 'id' ? 'Katalog Lintas Format' : 'Cross-Format Catalog'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Buka buku, komik, manga, atau kajian sains langsung di peramban tanpa instalasi.'
                : 'Open books, comics, manga, or open-science studies directly in your browser.'}
            </p>
          </div>

          {/* Functional Segmented Filter Controls */}
          <div
            role="tablist"
            aria-label={lang === 'id' ? 'Filter kategori katalog' : 'Filter catalog category'}
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#13161C]"
          >
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-[#232732] dark:bg-[#13161C]">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Tidak ada karya yang cocok dengan pencarian Anda.' : 'No works match your current filter.'}
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Coba kata kunci lain atau kirim karya baru ke katalog VZ Library.'
                : 'Try a different keyword or submit a new work to the VZ Library catalog.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveTab('all');
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-200 dark:hover:bg-[#191E28]"
              >
                {lang === 'id' ? 'Reset Filter' : 'Reset Filters'}
              </button>
              <Link
                href="/submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                {lang === 'id' ? 'Kirim Karya' : 'Submit Work'}
              </Link>
            </div>
          </div>
        ) : (
          <div
            data-testid="catalog-grid"
            className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
          >
            {filteredItems.map((item) => {
              const isSaved = savedIds.has(item.id);
              const progress = readingProgress[item.id] ?? 0;
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-[#232732] dark:bg-[#13161C] dark:hover:border-slate-600"
                >
                  <CoverArtwork item={item} aspectClass="aspect-[3/4]" />

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {item.category.toUpperCase()} · {item.formats.slice(0, 2).join(' / ')} ·{' '}
                        <span className="tabular-nums">{item.year}</span>
                      </p>
                      <h3 className="mt-1.5 font-display text-base font-semibold leading-snug text-slate-900 dark:text-white line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                        {item.author}
                      </p>
                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                        {item.summary[lang]}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-[#1E232E]">
                      {progress > 0 && (
                        <div className="mb-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{lang === 'id' ? 'Progres baca' : 'Progress'}</span>
                          <span className="font-mono tabular-nums">{progress}%</span>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenItem(item)}
                          className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap"
                        >
                          {item.category === 'comic' || item.category === 'manga'
                            ? lang === 'id'
                              ? 'Buka Pembaca'
                              : 'Open Reader'
                            : lang === 'id'
                              ? 'Baca Sekarang'
                              : 'Read Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveFlipbook(item)}
                          aria-label={`Buka '${item.title}' di Flipbook 3D`}
                          title={lang === 'id' ? 'Buka di Studio Flipbook 3D' : 'Open in 3D Flipbook Studio'}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300 whitespace-nowrap"
                        >
                          <Box className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSaved(item.id)}
                          aria-label={
                            isSaved
                              ? `Hapus '${item.title}' dari rak`
                              : `Simpan '${item.title}' ke rak`
                          }
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                            isSaved
                              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-400 dark:hover:bg-[#191E28]'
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
      </section>

      {/* VZ Desk & VZ Builder Ecosystem Compatibility Strip */}
      <section aria-labelledby="compat-heading" className="mt-16 border-t border-slate-200 pt-12 dark:border-[#232732]">
        <h2
          id="compat-heading"
          className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
        >
          {lang === 'id' ? 'Terhubung dengan VZ Desk & VZ Builder' : 'Built for VZ Desk & VZ Builder'}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          {lang === 'id'
            ? 'Tulis naskah di VZ Desk lalu terbitkan ke katalog VZ Library, atau sematkan buku, sitasi, dan koleksi langsung ke situs *.orgz.top, *.kopi.pw, dan *.kaca.blog.'
            : 'Draft manuscripts in VZ Desk and publish directly into VZ Library, or embed books, citations, and shelves into *.orgz.top, *.kopi.pw, and *.kaca.blog sites.'}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
            <div>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                desk.vz.gay → library.vz.gay · POST /api/compat/vzdesk
              </p>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Publikasi Naskah dari VZ Desk' : 'Publish Manuscripts from VZ Desk'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {lang === 'id'
                  ? 'Mendukung impor Markdown + YAML frontmatter dari VZ Docs, VZ Diary, dan VZ Press lengkap dengan pemetaan sitasi VZ Cite (APA, IEEE, BibTeX, RIS).'
                  : 'Accepts Markdown + YAML frontmatter from VZ Docs, VZ Diary, and VZ Press with VZ Cite-compatible APA, IEEE, BibTeX, and RIS exports.'}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/submit?tab=vzdesk"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 whitespace-nowrap"
              >
                <span>{lang === 'id' ? 'Buka Impor VZ Desk' : 'Open VZ Desk Import'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <a
                href={VZ_ECOSYSTEM_LINKS.desk}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <span>desk.vz.gay</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
            <div>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                library.vz.gay → builder.vz.gay · GET /api/compat/vzbuilder
              </p>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Widget Sematan untuk VZ Builder & Go-Blog' : 'Embed Widgets for VZ Builder & Go-Blog'}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {lang === 'id'
                  ? 'Hasilkan potongan HTML aman, blok sitasi BibTeX, dan umpan JSON-LD yang siap dipasang di situs pribadi, blog *.kaca.blog, maupun etalase VZ Business.'
                  : 'Generate clean HTML cards, BibTeX citation blocks, and JSON-LD feeds ready for personal sites, *.kaca.blog publications, and VZ Business storefronts.'}
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/submit?tab=vzbuilder"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 whitespace-nowrap"
              >
                <span>{lang === 'id' ? 'Buat Kode Sematan' : 'Generate Embed Code'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <a
                href={VZ_ECOSYSTEM_LINKS.builder}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <span>builder.vz.gay</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Modals (Existing Classic 2D Viewers + Additive 3D Flipbook Studio) */}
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
          handleOpenItem(it);
        }}
      />
    </div>
  );
}
