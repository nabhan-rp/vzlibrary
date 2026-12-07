'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isProductionVzLibraryHost, resolveLibraryHost } from '@/lib/hostRouter';
import type { Lang, LibraryItem, PortalHost } from '@/lib/types';

type ThemeMode = 'light' | 'dark';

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
    setSavedList((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((entry) => entry !== id) : [id, ...prev];
      try {
        localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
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
    }),
    [lang, setLang, theme, toggleTheme, activeHost, isMultiHostDomain, items, addItem, savedIds, toggleSaved, readingProgress, setProgress],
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
