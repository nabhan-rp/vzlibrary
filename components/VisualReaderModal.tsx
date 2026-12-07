'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Box,
  Columns2,
  ScrollText,
  X,
} from 'lucide-react';
import { useLibrary } from './LibraryProvider';
import type { LibraryItem, VisualPanel } from '@/lib/types';

type VisualViewMode = 'paged' | 'vertical';

export function VisualReaderModal({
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
    <VisualReaderInner
      key={item.id}
      item={item}
      onClose={onClose}
      onOpenFlipbook3D={onOpenFlipbook3D}
    />
  );
}

function VisualReaderInner({
  item,
  onClose,
  onOpenFlipbook3D,
}: {
  item: LibraryItem;
  onClose: () => void;
  onOpenFlipbook3D?: (item: LibraryItem) => void;
}) {
  const { lang, savedIds, toggleSaved, setProgress } = useLibrary();
  const isManga = item.category === 'manga';
  const [viewMode, setViewMode] = useState<VisualViewMode>('paged');
  const [rtlMode, setRtlMode] = useState<boolean>(
    item.category === 'manga' || item.readingDirection === 'rtl',
  );
  const [pageIdx, setPageIdx] = useState(0);

  const panels: VisualPanel[] =
    item.panels && item.panels.length > 0
      ? item.panels
      : [
          {
            pageNumber: 1,
            caption: `Halaman 01 — ${item.title}`,
            sceneNotes: item.summary[lang],
            dialogue: [item.summary[lang]],
            tone: item.category === 'manga' ? 'ink' : 'daylight',
            imageUrl: item.coverImage,
          },
        ];

  useEffect(() => {
    if (panels.length === 0) return;
    setProgress(item.id, Math.round(((pageIdx + 1) / panels.length) * 100));
  }, [item.id, pageIdx, panels.length, setProgress]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (viewMode === 'paged') {
        if (e.key === 'ArrowLeft') {
          setPageIdx((prev) =>
            rtlMode ? Math.min(panels.length - 1, prev + 1) : Math.max(0, prev - 1),
          );
        } else if (e.key === 'ArrowRight') {
          setPageIdx((prev) =>
            rtlMode ? Math.max(0, prev - 1) : Math.min(panels.length - 1, prev + 1),
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, viewMode, rtlMode, panels.length]);

  const isSaved = savedIds.has(item.id);
  const currentPanel = panels[Math.min(pageIdx, panels.length - 1)];

  const goNext = () => setPageIdx((prev) => Math.min(panels.length - 1, prev + 1));
  const goPrev = () => setPageIdx((prev) => Math.max(0, prev - 1));

  const renderPanelPlate = (panel: VisualPanel) => {
    const toneMap: Record<VisualPanel['tone'], string> = {
      ink: 'bg-[#121318] text-slate-100 border-slate-700',
      dusk: 'bg-[#1F2430] text-amber-50 border-amber-900/40',
      parchment: 'bg-[#F5F1E6] text-stone-900 border-stone-300',
      daylight: 'bg-white text-slate-900 border-slate-200',
    };

    return (
      <figure
        key={panel.pageNumber}
        className={`mx-auto w-full max-w-2xl overflow-hidden rounded-xl border shadow-sm ${toneMap[panel.tone]}`}
      >
        <div className="flex items-center justify-between border-b border-current/15 px-5 py-3 font-mono text-xs opacity-75">
          <span>{panel.caption}</span>
          <span className="tabular-nums">
            {rtlMode ? 'RTL ←' : 'LTR →'} · {panel.pageNumber}/{panels.length}
          </span>
        </div>

        {panel.imageUrl ? (
          <div className="relative aspect-[3/4] max-h-[520px] w-full overflow-hidden bg-black/20">
            <Image
              src={panel.imageUrl}
              alt={panel.caption}
              fill
              sizes="(max-width: 768px) 100vw, 672px"
              referrerPolicy="no-referrer"
              className="object-contain"
            />
          </div>
        ) : (
          <div className="grid min-h-[300px] grid-cols-1 gap-4 p-6 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-lg border-2 border-current/25 p-4">
              <span className="font-mono text-[11px] opacity-65">
                {isManga ? 'PANEL 01 · TONE MONOKROM' : 'PANEL 01 · GRAFIS'}
              </span>
              <p className="my-6 text-sm leading-relaxed opacity-90">{panel.sceneNotes}</p>
              <span className="font-mono text-[11px] opacity-60">{item.accessionNumber}</span>
            </div>
            <div className="flex flex-col justify-center gap-3 rounded-lg border-2 border-current/25 p-4">
              {panel.dialogue.map((line, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-current/20 bg-current/5 p-3 text-sm leading-relaxed"
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}

        <figcaption className="border-t border-current/15 px-5 py-4 text-xs leading-relaxed opacity-85">
          <p className="font-medium">{panel.sceneNotes}</p>
          {panel.imageUrl && panel.dialogue.length > 0 && (
            <ul className="mt-2 space-y-1 opacity-90">
              {panel.dialogue.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </figcaption>
      </figure>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pembaca ${item.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-0 sm:p-6"
    >
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden bg-[#0E1117] text-slate-100 shadow-2xl sm:rounded-2xl border border-[#232732]">
        {/* Reader Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232732] px-4 py-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] text-slate-400">
              {isManga ? 'VZ Manga' : 'VZ Comic'} · {item.formats.join(' / ')}
            </p>
            <h2 className="truncate font-display text-sm font-semibold text-white">
              {item.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Paged vs Vertical Scroll Toggle */}
            <div
              role="group"
              aria-label="Mode tata letak baca"
              className="flex items-center rounded-lg border border-[#232732] bg-[#13161C] p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setViewMode('paged')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium whitespace-nowrap ${
                  viewMode === 'paged' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Per Halaman' : 'Paged'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('vertical')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium whitespace-nowrap ${
                  viewMode === 'vertical' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ScrollText className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Gulir Vertikal' : 'Vertical Scroll'}</span>
              </button>
            </div>

            {/* Reading Direction Toggle (RTL / LTR) */}
            {viewMode === 'paged' && (
              <button
                type="button"
                onClick={() => setRtlMode((r) => !r)}
                className="rounded-lg border border-[#232732] bg-[#13161C] px-3 py-1.5 font-mono text-xs text-slate-200 hover:bg-[#1E2430] whitespace-nowrap"
              >
                {rtlMode
                  ? lang === 'id'
                    ? 'Arah: Kanan → Kiri (RTL)'
                    : 'Direction: RTL'
                  : lang === 'id'
                    ? 'Arah: Kiri → Kanan (LTR)'
                    : 'Direction: LTR'}
              </button>
            )}

            <button
              type="button"
              onClick={() => toggleSaved(item.id)}
              aria-label={isSaved ? `Hapus '${item.title}' dari rak` : `Simpan '${item.title}' ke rak`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                isSaved
                  ? 'border-blue-500 bg-blue-950/60 text-blue-300'
                  : 'border-[#232732] bg-[#13161C] text-slate-200 hover:bg-[#1E2430]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{isSaved ? (lang === 'id' ? 'Tersimpan' : 'Saved') : (lang === 'id' ? 'Simpan' : 'Save')}</span>
            </button>

            {onOpenFlipbook3D && (
              <button
                type="button"
                onClick={() => onOpenFlipbook3D(item)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Flipbook 3D</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pembaca visual"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#232732] bg-[#13161C] text-slate-200 hover:bg-[#1E2430]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1 w-full bg-[#1C212C]">
          <div
            className="h-full bg-amber-500 transition-all duration-200"
            style={{ width: `${Math.round(((pageIdx + 1) / panels.length) * 100)}%` }}
          />
        </div>

        {/* Viewer Surface */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
          {viewMode === 'vertical' ? (
            <div className="space-y-6">{panels.map((panel) => renderPanelPlate(panel))}</div>
          ) : (
            <div className="flex flex-col items-center">
              {renderPanelPlate(currentPanel)}

              {/* Paged Controls (Respects RTL vs LTR visually!) */}
              <div className="mt-6 flex items-center justify-center gap-4">
                {rtlMode ? (
                  <>
                    <button
                      type="button"
                      disabled={pageIdx >= panels.length - 1}
                      onClick={goNext}
                      className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-slate-900 disabled:opacity-35 hover:bg-slate-200 whitespace-nowrap"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>{lang === 'id' ? 'Halaman Berikutnya (RTL)' : 'Next Page (RTL)'}</span>
                    </button>
                    <span className="font-mono text-xs tabular-nums text-slate-400">
                      {pageIdx + 1} / {panels.length}
                    </span>
                    <button
                      type="button"
                      disabled={pageIdx === 0}
                      onClick={goPrev}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#2B3140] px-4 py-2 text-xs font-medium text-slate-200 disabled:opacity-35 hover:bg-[#191E28] whitespace-nowrap"
                    >
                      <span>{lang === 'id' ? 'Sebelumnya' : 'Previous'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={pageIdx === 0}
                      onClick={goPrev}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#2B3140] px-4 py-2 text-xs font-medium text-slate-200 disabled:opacity-35 hover:bg-[#191E28] whitespace-nowrap"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>{lang === 'id' ? 'Sebelumnya' : 'Previous'}</span>
                    </button>
                    <span className="font-mono text-xs tabular-nums text-slate-400">
                      {pageIdx + 1} / {panels.length}
                    </span>
                    <button
                      type="button"
                      disabled={pageIdx >= panels.length - 1}
                      onClick={goNext}
                      className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-slate-900 disabled:opacity-35 hover:bg-slate-200 whitespace-nowrap"
                    >
                      <span>{lang === 'id' ? 'Halaman Berikutnya' : 'Next Page'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
