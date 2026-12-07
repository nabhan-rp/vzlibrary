'use client';

import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import { useLibrary } from './LibraryProvider';
import { formatCitation } from '@/lib/libraryEngine';
import type { CitationStyle, LibraryItem } from '@/lib/types';

type ReaderPaper = 'paper' | 'sepia' | 'night';

export function BookReaderModal({
  item,
  onClose,
  onOpenFlipbook3D,
}: {
  item: LibraryItem | null;
  onClose: () => void;
  onOpenFlipbook3D?: (item: LibraryItem) => void;
}) {
  if (!item) return null;
  return (
    <BookReaderInner
      key={item.id}
      item={item}
      onClose={onClose}
      onOpenFlipbook3D={onOpenFlipbook3D}
    />
  );
}

function BookReaderInner({
  item,
  onClose,
  onOpenFlipbook3D,
}: {
  item: LibraryItem;
  onClose: () => void;
  onOpenFlipbook3D?: (item: LibraryItem) => void;
}) {
  const { lang, savedIds, toggleSaved, setProgress } = useLibrary();
  const [chapterIdx, setChapterIdx] = useState(0);
  const [fontSize, setFontSize] = useState(17);
  const [paper, setPaper] = useState<ReaderPaper>('paper');
  const [citeStyle, setCiteStyle] = useState<CitationStyle>('apa');
  const [copiedCite, setCopiedCite] = useState(false);

  useEffect(() => {
    const total = Math.max(1, item.chapters?.length ?? 1);
    const pct = Math.round(((chapterIdx + 1) / total) * 100);
    setProgress(item.id, pct);
  }, [item.id, item.chapters?.length, chapterIdx, setProgress]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const chapters = item.chapters && item.chapters.length > 0
    ? item.chapters
    : [
        {
          id: 'default-ch',
          number: 1,
          title: item.title,
          readMinutes: 5,
          paragraphs: [item.summary[lang]],
        },
      ];

  const currentChapter = chapters[Math.min(chapterIdx, chapters.length - 1)];
  const isSaved = savedIds.has(item.id);
  const citationText = formatCitation(item, citeStyle);

  const paperStyles: Record<ReaderPaper, string> = {
    paper: 'bg-[#FFFFFF] text-slate-900',
    sepia: 'bg-[#F7F3E9] text-[#292524]',
    night: 'bg-[#11141B] text-slate-100',
  };

  const handleCopyCitation = async () => {
    try {
      await navigator.clipboard.writeText(citationText);
      setCopiedCite(true);
      setTimeout(() => setCopiedCite(false), 1800);
    } catch {
      setCopiedCite(true);
      setTimeout(() => setCopiedCite(false), 1800);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Ruang Baca ${item.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-0 sm:p-6"
    >
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden bg-white shadow-2xl sm:rounded-2xl border border-slate-200 dark:border-[#232732] dark:bg-[#13161C]">
        {/* Reader Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-[#232732] dark:bg-[#0E1117]">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {item.accessionNumber} · {item.formats.join(' / ')}
            </p>
            <h2 className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
              {item.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Font size controls */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-[#232732] dark:bg-[#13161C]">
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.max(14, s - 1))}
                aria-label="Perkecil ukuran huruf"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1E2430]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="px-2 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                {fontSize}px
              </span>
              <button
                type="button"
                onClick={() => setFontSize((s) => Math.min(24, s + 1))}
                aria-label="Perbesar ukuran huruf"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1E2430]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Paper surface selector */}
            <div
              role="group"
              aria-label="Tema kertas bacaan"
              className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-[#232732] dark:bg-[#13161C]"
            >
              {(
                [
                  { id: 'paper', label: lang === 'id' ? 'Putih' : 'Paper' },
                  { id: 'sepia', label: 'Sepia' },
                  { id: 'night', label: lang === 'id' ? 'Malam' : 'Night' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaper(opt.id)}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap ${
                    paper === opt.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => toggleSaved(item.id)}
              aria-label={isSaved ? `Hapus '${item.title}' dari rak` : `Simpan '${item.title}' ke rak`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                isSaved
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{isSaved ? (lang === 'id' ? 'Tersimpan' : 'Saved') : (lang === 'id' ? 'Simpan' : 'Save')}</span>
            </button>

            {onOpenFlipbook3D && (
              <button
                type="button"
                onClick={() => onOpenFlipbook3D(item)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600/40 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-500/40 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/50 whitespace-nowrap"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Flipbook 3D</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup ruang baca"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Reading Progress Hairline */}
        <div className="h-1 w-full bg-slate-200 dark:bg-[#232732]">
          <div
            className="h-full bg-blue-600 transition-all duration-200"
            style={{ width: `${Math.round(((chapterIdx + 1) / chapters.length) * 100)}%` }}
          />
        </div>

        {/* Body Split: TOC Sidebar + Reading Canvas */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[260px_1fr]">
          {/* Chapter List & Citation Sidebar */}
          <aside className="hidden lg:flex flex-col justify-between overflow-y-auto border-r border-slate-200 bg-slate-50/70 p-4 dark:border-[#232732] dark:bg-[#0E1117]">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Daftar Bab' : 'Chapters'}
              </p>
              <ul className="mt-3 space-y-1">
                {chapters.map((ch, idx) => (
                  <li key={ch.id}>
                    <button
                      type="button"
                      onClick={() => setChapterIdx(idx)}
                      className={`w-full rounded-lg px-3 py-2 text-left text-xs leading-snug transition-colors ${
                        idx === chapterIdx
                          ? 'bg-slate-900 font-medium text-white dark:bg-white dark:text-slate-900'
                          : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-[#191E28]'
                      }`}
                    >
                      {ch.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Quick Citation Export (VZ Cite compatible) */}
            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-[#232732]">
              <div className="flex items-center justify-between">
                <label htmlFor="reader-cite-style" className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'id' ? 'Sitasi Cepat' : 'Quick Citation'}
                </label>
                <select
                  id="reader-cite-style"
                  value={citeStyle}
                  onChange={(e) => setCiteStyle(e.target.value as CitationStyle)}
                  className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200"
                >
                  <option value="apa">APA 7</option>
                  <option value="ieee">IEEE</option>
                  <option value="mla">MLA 9</option>
                  <option value="bibtex">BibTeX</option>
                </select>
              </div>
              <p className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-300 break-words">
                {citationText}
              </p>
              <button
                type="button"
                onClick={handleCopyCitation}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#191E28]"
              >
                {copiedCite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCite ? (lang === 'id' ? 'Sitasi Tersalin' : 'Copied') : (lang === 'id' ? 'Salin Sitasi' : 'Copy Citation')}</span>
              </button>
            </div>
          </aside>

          {/* Editorial Reading Surface */}
          <div className={`overflow-y-auto px-6 py-8 sm:px-12 sm:py-10 ${paperStyles[paper]}`}>
            <article className="mx-auto reading-measure">
              <p className="font-mono text-xs opacity-65">
                {item.author} · {item.year} · {currentChapter.readMinutes} {lang === 'id' ? 'mnt baca' : 'min read'}
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl text-balance">
                {currentChapter.title}
              </h3>
              <hr className="my-6 border-current/15" />

              <div className="space-y-5" style={{ fontSize: `${fontSize}px`, lineHeight: 1.78 }}>
                {currentChapter.paragraphs.map((para, idx) => (
                  <p key={idx} className="opacity-92">
                    {para}
                  </p>
                ))}
              </div>

              {/* Chapter Navigation Footer */}
              <div className="mt-10 flex items-center justify-between border-t border-current/15 pt-6">
                <button
                  type="button"
                  disabled={chapterIdx === 0}
                  onClick={() => setChapterIdx((idx) => Math.max(0, idx - 1))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 px-4 py-2 text-xs font-medium disabled:opacity-35 hover:bg-current/5"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>{lang === 'id' ? 'Bab Sebelumnya' : 'Previous Chapter'}</span>
                </button>
                <span className="font-mono text-xs tabular-nums opacity-70">
                  {chapterIdx + 1} / {chapters.length}
                </span>
                <button
                  type="button"
                  disabled={chapterIdx >= chapters.length - 1}
                  onClick={() => setChapterIdx((idx) => Math.min(chapters.length - 1, idx + 1))}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 px-4 py-2 text-xs font-medium disabled:opacity-35 hover:bg-current/5"
                >
                  <span>{lang === 'id' ? 'Bab Berikutnya' : 'Next Chapter'}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
