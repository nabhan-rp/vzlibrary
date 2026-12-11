'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Globe, Menu, Moon, Sun, X } from 'lucide-react';
import { AccountMenu } from './AccountMenu';
import { useLibrary } from './LibraryProvider';
import { PortalSubAppLink } from './PortalSubAppLink';
import { getPortalBySubApp, VZ_ECOSYSTEM_LINKS, VZ_JOURNAL_EXTERNAL } from '@/lib/hostRouter';
import type { LibrarySubApp } from '@/lib/types';

export function LibraryShell({
  activeSubApp,
  children,
}: {
  activeSubApp: LibrarySubApp;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { lang, setLang, theme, toggleTheme, authUser, myAccountUrl, signOut } = useLibrary();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const brand = getPortalBySubApp(activeSubApp);

  const navLinks: Array<{ subApp: LibrarySubApp; href: string; label: string; active: boolean }> = [
    { subApp: 'books', href: '/books', label: 'Books', active: pathname === '/books' || activeSubApp === 'books' },
    { subApp: 'comic', href: '/comic', label: 'Comic', active: pathname === '/comic' || activeSubApp === 'comic' },
    { subApp: 'manga', href: '/manga', label: 'Manga', active: pathname === '/manga' || activeSubApp === 'manga' },
    { subApp: 'science', href: '/science', label: 'Science', active: pathname === '/science' || activeSubApp === 'science' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-[#FAFAFA]/95 backdrop-blur-sm dark:border-[#232732] dark:bg-[#0B0D11]/95">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-2 sm:gap-4 md:gap-8 px-3 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <PortalSubAppLink
            subApp="hub"
            className="min-w-0 truncate font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            {activeSubApp === 'hub' ? 'VZ Library' : brand.brandName}
          </PortalSubAppLink>

          {/* Zone 2: 5 concise single-line nav links (including external VZ Journal) */}
          <nav
            aria-label={lang === 'id' ? 'Navigasi Utama VZ Library' : 'Primary VZ Library Navigation'}
            className="hidden md:flex items-center gap-6 text-sm font-medium shrink-0"
          >
            {navLinks.map((item) => (
              <PortalSubAppLink
                key={item.subApp}
                subApp={item.subApp}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  item.active
                    ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {item.label}
              </PortalSubAppLink>
            ))}
            <a
              href={VZ_JOURNAL_EXTERNAL.url}
              target="_blank"
              rel="noopener noreferrer"
              title={VZ_JOURNAL_EXTERNAL.statusLabel[lang]}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
            >
              <span>Journal</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </nav>

          {/* Zone 3: Account menu + Primary CTA + Mobile menu trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <AccountMenu />
            <Link
              href="/submit"
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-2.5 sm:px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {lang === 'id' ? 'Kirim Karya' : 'Submit Work'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={
                mobileMenuOpen
                  ? lang === 'id'
                    ? 'Tutup menu navigasi'
                    : 'Close navigation menu'
                  : lang === 'id'
                    ? 'Buka menu navigasi'
                    : 'Open navigation menu'
              }
              className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label={lang === 'id' ? 'Navigasi Mobile' : 'Mobile Navigation'}
            className="md:hidden border-t border-slate-200 bg-white px-4 py-4 dark:border-[#232732] dark:bg-[#13161C]"
          >
            <div className="flex flex-col gap-1">
              <PortalSubAppLink
                subApp="hub"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
              >
                {lang === 'id' ? 'Portal VZ Library' : 'VZ Library Hub'}
              </PortalSubAppLink>
              {navLinks.map((item) => (
                <PortalSubAppLink
                  key={item.subApp}
                  subApp={item.subApp}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
                >
                  VZ {item.label}
                </PortalSubAppLink>
              ))}
              <a
                href={VZ_JOURNAL_EXTERNAL.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#191E28]"
              >
                <span>VZ Journal (OJS · Coming Soon)</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>

              <div className="my-2 border-t border-slate-200 dark:border-[#232732]" />

              <a
                href={myAccountUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
              >
                <span>{lang === 'id' ? 'Kelola Akun VZ' : 'Manage VZ Account'}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>

              {authUser ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void signOut();
                  }}
                  className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  {lang === 'id' ? `Keluar (${authUser.name})` : `Sign out (${authUser.name})`}
                </button>
              ) : (
                <a
                  href={`/api/auth/login?returnTo=${encodeURIComponent(pathname || '/')}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
                >
                  {lang === 'id' ? 'Masuk dengan Akun VZ' : 'Sign in with VZ Account'}
                </a>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Institutional Ecosystem Footer */}
      <footer className="mt-16 border-t border-slate-200 bg-white dark:border-[#232732] dark:bg-[#0E1117]">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
            <div className="md:col-span-1">
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                VZ Library
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {lang === 'id'
                  ? 'Perpustakaan digital all-in-one dalam ekosistem vz.gay di bawah naungan PT Galeri Langkah Bahagia Yuwana (galbay).'
                  : 'All-in-one digital library within the vz.gay ecosystem operated by PT Galeri Langkah Bahagia Yuwana (galbay).'}
              </p>

              {/* Preference Controls (Theme + Language) */}
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={
                    theme === 'dark'
                      ? lang === 'id'
                        ? 'Ubah ke mode terang'
                        : 'Switch to light mode'
                      : lang === 'id'
                        ? 'Ubah ke mode gelap'
                        : 'Switch to dark mode'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28] whitespace-nowrap"
                >
                  {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{theme === 'dark' ? (lang === 'id' ? 'Terang' : 'Light') : (lang === 'id' ? 'Gelap' : 'Dark')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLang(lang === 'id' ? 'en' : 'id')}
                  aria-label={lang === 'id' ? 'Switch language to English' : 'Ubah bahasa ke Indonesia'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28] whitespace-nowrap"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>{lang === 'id' ? 'ID → EN' : 'EN → ID'}</span>
                </button>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Sub-Aplikasi VZ Library' : 'VZ Library Sub-Apps'}
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <PortalSubAppLink subApp="hub" className="hover:text-slate-900 dark:hover:text-white">
                    VZ Library Hub · library.vz.gay
                  </PortalSubAppLink>
                </li>
                <li>
                  <PortalSubAppLink subApp="books" className="hover:text-slate-900 dark:hover:text-white">
                    VZ Books · books.vz.gay
                  </PortalSubAppLink>
                </li>
                <li>
                  <PortalSubAppLink subApp="comic" className="hover:text-slate-900 dark:hover:text-white">
                    VZ Comic · comic.vz.gay
                  </PortalSubAppLink>
                </li>
                <li>
                  <PortalSubAppLink subApp="manga" className="hover:text-slate-900 dark:hover:text-white">
                    VZ Manga · manga.vz.gay
                  </PortalSubAppLink>
                </li>
                <li>
                  <PortalSubAppLink subApp="science" className="hover:text-slate-900 dark:hover:text-white">
                    VZ Science & Knowledge · science.vz.gay
                  </PortalSubAppLink>
                </li>
                <li>
                  <a
                    href={VZ_JOURNAL_EXTERNAL.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span>VZ Journal (OJS · Coming Soon)</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Integrasi Ekosistem vz.gay' : 'vz.gay Ecosystem Bridges'}
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.myAccount}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    {lang === 'id' ? 'Kelola Akun VZ · myaccount.vz.gay' : 'Manage VZ Account · myaccount.vz.gay'}
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.desk}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    VZ Desk · desk.vz.gay
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.builder}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    VZ Builder · builder.vz.gay
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.goBlog}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    Go-Blog · go-blog.vz.gay
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.green}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    VZ Green · green.vz.gay
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.fit}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    VZ Fit & Health · fit.vz.gay
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.inkframeFlipbook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    InkFrame Flipbook 3D · game.vz.gay
                  </a>
                </li>
                <li>
                  <a
                    href={VZ_ECOSYSTEM_LINKS.portal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-900 dark:hover:text-white"
                  >
                    Portal Utama · vz.gay
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Indeks SEO & Crawler AI' : 'SEO & AI Crawler Index'}
              </h2>
              <ul className="mt-3 space-y-2 font-mono text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <a href="/llms.txt" className="hover:text-slate-900 dark:hover:text-white">
                    /llms.txt
                  </a>
                </li>
                <li>
                  <a href="/llms-full.txt" className="hover:text-slate-900 dark:hover:text-white">
                    /llms-full.txt
                  </a>
                </li>
                <li>
                  <a href="/llvm.txt" className="hover:text-slate-900 dark:hover:text-white">
                    /llvm.txt
                  </a>
                </li>
                <li>
                  <a href="/llvm-full.txt" className="hover:text-slate-900 dark:hover:text-white">
                    /llvm-full.txt
                  </a>
                </li>
                <li>
                  <a href="/sitemap.xml" className="hover:text-slate-900 dark:hover:text-white">
                    /sitemap.xml
                  </a>
                </li>
                <li>
                  <a href="/robots.txt" className="hover:text-slate-900 dark:hover:text-white">
                    /robots.txt
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-slate-200 pt-6 text-xs text-slate-500 dark:border-[#232732] dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} PT Galeri Langkah Bahagia Yuwana (galbay) · vz.gay</p>
            <p className="font-mono text-[11px]">
              library.vz.gay · books.vz.gay · comic.vz.gay · manga.vz.gay · science.vz.gay
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
