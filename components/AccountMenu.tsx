'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, ChevronDown, LogIn, LogOut, UserCircle2 } from 'lucide-react';
import { useLibrary } from './LibraryProvider';

/**
 * Clean, jargon-free profile & account menu rendered across all VZ Library subdomains.
 * Always provides direct access to https://myaccount.vz.gay and VZ Account sign-in/out.
 */
export function AccountMenu() {
  const pathname = usePathname();
  const { lang, authUser, myAccountUrl, signOut } = useLibrary();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const loginHref = `/api/auth/login?returnTo=${encodeURIComponent(pathname || '/')}`;
  const initials = authUser?.name
    ? authUser.name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('')
    : '';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={
          authUser
            ? lang === 'id'
              ? `Menu profil ${authUser.name}`
              : `${authUser.name} profile menu`
            : lang === 'id'
              ? 'Menu Akun VZ'
              : 'VZ Account menu'
        }
        className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-slate-200 bg-white px-2 sm:px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#191E28] whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {authUser ? (
          <span
            aria-hidden="true"
            className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-blue-700 text-[10px] font-semibold text-white"
          >
            {initials || 'VZ'}
          </span>
        ) : (
          <UserCircle2 className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        )}
        <span className="hidden sm:inline max-w-[110px] truncate">
          {authUser ? authUser.name : lang === 'id' ? 'Akun VZ' : 'VZ Account'}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#232732] dark:bg-[#13161C] z-50"
        >
          {authUser ? (
            <div className="border-b border-slate-100 px-3 py-2.5 dark:border-[#1E232E]">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {authUser.name}
              </p>
              {(authUser.vzMail || authUser.email || authUser.username) && (
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {authUser.vzMail || authUser.email || `@${authUser.username}`}
                </p>
              )}
            </div>
          ) : (
            <div className="border-b border-slate-100 px-3 py-2 dark:border-[#1E232E]">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Akun VZ' : 'VZ Account'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Sinkronkan rak bacaan lintas layanan VZ.'
                  : 'Sync your reading shelf across VZ services.'}
              </p>
            </div>
          )}

          <div className="py-1">
            {!authUser && (
              <a
                role="menuitem"
                href={loginHref}
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
              >
                <LogIn className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>{lang === 'id' ? 'Masuk dengan Akun VZ' : 'Sign in with VZ Account'}</span>
              </a>
            )}

            <a
              role="menuitem"
              href={myAccountUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
            >
              <span>{lang === 'id' ? 'Kelola Akun VZ' : 'Manage VZ Account'}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </a>

            {authUser && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  void signOut();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Keluar' : 'Sign out'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
