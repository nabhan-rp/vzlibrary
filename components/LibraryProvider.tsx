'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isProductionVzLibraryHost, resolveLibraryHost, VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import type { Lang, LibraryItem, PortalHost } from '@/lib/types';

type ThemeMode = 'light' | 'dark';

export interface VzProfileUser {
  name: string;
  username: string | null;
  email: string | null;
  vzMail: string | null;
}

interface LibraryContextValue {
  lang: Lang;
  setLang: (next: Lang) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  activeHost: PortalHost;
  isMultiHostDomain: boolean;
  items: LibraryItem[];
  addItem: (item: LibraryItem) => void;
  savedIds: Set<string>;
  toggleSaved: (id: string) => void;
  readingProgress: Record<string, number>;
  setProgress: (id: string, percent: number) => void;
  authUser: VzProfileUser | null;
  authLoaded: boolean;
  myAccountUrl: string;
  signOut: () => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

const STORAGE_SUBMITTED_KEY = 'vz_library_submitted_items_v1';
const STORAGE_SAVED_KEY = 'vz_library_saved_ids_v1';
const STORAGE_PROGRESS_KEY = 'vz_library_reading_progress_v1';
const STORAGE_LANG_KEY = 'vz_library_lang_v1';
const STORAGE_THEME_KEY = 'vz_library_theme';

export function LibraryProvider({
  children,
  initialItems,
  initialHost,
  initialIsMultiHost = false,
}: {
  children: React.ReactNode;
  initialItems: LibraryItem[];
  initialHost: PortalHost;
  initialIsMultiHost?: boolean;
}) {
  const [lang, setLangState] = useState<Lang>('id');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeHost, setActiveHost] = useState<PortalHost>(initialHost);
  const [isMultiHostDomain, setIsMultiHostDomain] = useState<boolean>(initialIsMultiHost);
  const [submittedItems, setSubmittedItems] = useState<LibraryItem[]>([]);
  const [savedList, setSavedList] = useState<string[]>(['bk-atlas-maritim', 'sc-karbon-mangrove']);
  const [readingProgress, setReadingProgress] = useState<Record<string, number>>({});
  const [authUser, setAuthUser] = useState<VzProfileUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState<boolean>(false);
  const [myAccountUrl, setMyAccountUrl] = useState<string>(VZ_ECOSYSTEM_LINKS.myAccount);

  const authUserRef = useRef<VzProfileUser | null>(null);
  const readingProgressRef = useRef<Record<string, number>>({});
  const savedListRef = useRef<string[]>(['bk-atlas-maritim', 'sc-karbon-mangrove']);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  useEffect(() => {
    readingProgressRef.current = readingProgress;
  }, [readingProgress]);

  useEffect(() => {
    savedListRef.current = savedList;
  }, [savedList]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const browserHost = window.location.hostname;
        if (browserHost && isProductionVzLibraryHost(browserHost)) {
          setIsMultiHostDomain(true);
          setActiveHost(resolveLibraryHost(browserHost).host);
        }
        const storedLang = localStorage.getItem(STORAGE_LANG_KEY);
        if (storedLang === 'en' || storedLang === 'id') {
          setLangState(storedLang);
          document.documentElement.lang = storedLang;
        }

        const storedTheme = localStorage.getItem(STORAGE_THEME_KEY);
        if (storedTheme === 'dark' || storedTheme === 'light') {
          setTheme(storedTheme);
          document.documentElement.classList.toggle('dark', storedTheme === 'dark');
        } else {
          const isDarkDom = document.documentElement.classList.contains('dark');
          setTheme(isDarkDom ? 'dark' : 'light');
        }

        const rawSubmitted = localStorage.getItem(STORAGE_SUBMITTED_KEY);
        if (rawSubmitted) {
          const parsed = JSON.parse(rawSubmitted);
          if (Array.isArray(parsed)) {
            setSubmittedItems(parsed as LibraryItem[]);
          }
        }

        const rawSaved = localStorage.getItem(STORAGE_SAVED_KEY);
        if (rawSaved) {
          const parsed = JSON.parse(rawSaved);
          if (Array.isArray(parsed)) {
            setSavedList(parsed.filter((x): x is string => typeof x === 'string'));
          }
        }

        const rawProgress = localStorage.getItem(STORAGE_PROGRESS_KEY);
        if (rawProgress) {
          const parsed = JSON.parse(rawProgress);
          if (parsed && typeof parsed === 'object') {
            setReadingProgress(parsed as Record<string, number>);
          }
        }
      } catch {
        // Ignore storage quota or restricted iframe storage errors
      }
    });

    fetch('/api/catalog')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { ok?: boolean; items?: LibraryItem[] } | null) => {
        if (!active || !payload?.ok || !Array.isArray(payload.items)) return;
        const initialIds = new Set(initialItems.map((it) => it.id));
        const remoteNew = payload.items.filter((it) => !initialIds.has(it.id));
        if (remoteNew.length > 0) {
          setSubmittedItems((prev) => {
            const seen = new Set<string>();
            const merged: LibraryItem[] = [];
            for (const entry of [...remoteNew, ...prev]) {
              if (!seen.has(entry.id)) {
                seen.add(entry.id);
                merged.push(entry);
              }
            }
            return merged;
          });
        }
      })
      .catch(() => {
        // Ignore offline/network errors and rely on localStorage + SSR seed
      });

    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            ok?: boolean;
            authenticated?: boolean;
            user?: VzProfileUser | null;
            myAccountUrl?: string;
          } | null,
        ) => {
          if (!active) return;
          if (payload?.myAccountUrl && /^https:\/\//i.test(payload.myAccountUrl)) {
            setMyAccountUrl(payload.myAccountUrl);
          }
          if (payload?.authenticated && payload.user) {
            setAuthUser(payload.user);
            authUserRef.current = payload.user;

            // Hydrate dual-identity shelf from server for authenticated accounts
            fetch('/api/bookmarks', { credentials: 'same-origin' })
              .then((res) => (res.ok ? res.json() : null))
              .then(
                (
                  bmPayload: {
                    ok?: boolean;
                    savedIds?: string[];
                    readingProgress?: Record<string, number>;
                  } | null,
                ) => {
                  if (!active || !bmPayload?.ok) return;
                  if (Array.isArray(bmPayload.savedIds) && bmPayload.savedIds.length > 0) {
                    setSavedList((prev) => {
                      const merged = Array.from(new Set([...bmPayload.savedIds!, ...prev]));
                      try {
                        localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(merged));
                      } catch {
                        // ignore
                      }
                      return merged;
                    });
                  }
                  if (bmPayload.readingProgress && typeof bmPayload.readingProgress === 'object') {
                    setReadingProgress((prev) => {
                      const next = { ...prev };
                      for (const [itemId, pct] of Object.entries(bmPayload.readingProgress!)) {
                        next[itemId] = Math.max(next[itemId] ?? 0, Number(pct) || 0);
                      }
                      try {
                        localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(next));
                      } catch {
                        // ignore
                      }
                      return next;
                    });
                  }
                },
              )
              .catch(() => {
                // Keep local shelf on transient network error
              });
          } else {
            setAuthUser(null);
            authUserRef.current = null;
          }
          setAuthLoaded(true);
        },
      )
      .catch(() => {
        if (active) setAuthLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [initialItems]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem(STORAGE_LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem(STORAGE_THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const addItem = useCallback((item: LibraryItem) => {
    setSubmittedItems((prev) => {
      const next = [item, ...prev.filter((existing) => existing.id !== item.id && existing.slug !== item.slug)];
      try {
        localStorage.setItem(STORAGE_SUBMITTED_KEY, JSON.stringify(next.slice(0, 40)));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleSaved = useCallback((id: string) => {
    const exists = savedListRef.current.includes(id);
    const nextList = exists
      ? savedListRef.current.filter((entry) => entry !== id)
      : [id, ...savedListRef.current];
    savedListRef.current = nextList;

    setSavedList((prev) => {
      const prevExists = prev.includes(id);
      const next = prevExists ? prev.filter((entry) => entry !== id) : [id, ...prev];
      try {
        localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (authUserRef.current) {
      if (exists) {
        void fetch(`/api/bookmarks?itemId=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'VZLibrary' },
        }).catch(() => undefined);
      } else {
        const currentProgress = readingProgressRef.current[id] ?? 0;
        void fetch('/api/bookmarks', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'VZLibrary',
          },
          body: JSON.stringify({
            itemId: id,
            progressPct: currentProgress,
            readingXp: Math.round(currentProgress * 2),
          }),
        }).catch(() => undefined);
      }
    }
  }, []);

  const setProgress = useCallback((id: string, percent: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    setReadingProgress((prev) => {
      if (prev[id] === clamped) return prev;
      const next = { ...prev, [id]: clamped };
      try {
        localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });

    if (authUserRef.current && clamped > 0) {
      void fetch('/api/bookmarks', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'VZLibrary',
        },
        body: JSON.stringify({
          itemId: id,
          progressPct: clamped,
          readingXp: Math.round(clamped * 2),
        }),
      }).catch(() => undefined);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'VZLibrary' },
      });
    } catch {
      // ignore network errors on sign-out
    } finally {
      setAuthUser(null);
      authUserRef.current = null;
    }
  }, []);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const merged: LibraryItem[] = [];
    for (const item of [...submittedItems, ...initialItems]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [submittedItems, initialItems]);

  const savedIds = useMemo(() => new Set(savedList), [savedList]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      lang,
      setLang,
      theme,
      toggleTheme,
      activeHost,
      isMultiHostDomain,
      items,
      addItem,
      savedIds,
      toggleSaved,
      readingProgress,
      setProgress,
      authUser,
      authLoaded,
      myAccountUrl,
      signOut,
    }),
    [
      lang,
      setLang,
      theme,
      toggleTheme,
      activeHost,
      isMultiHostDomain,
      items,
      addItem,
      savedIds,
      toggleSaved,
      readingProgress,
      setProgress,
      authUser,
      authLoaded,
      myAccountUrl,
      signOut,
    ],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within LibraryProvider');
  }
  return ctx;
}
