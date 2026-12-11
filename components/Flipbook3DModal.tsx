'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLibrary } from './LibraryProvider';
import {
  buildFlipbookPages,
  calculateReadingXp,
  FLIPBOOK_BINDING_THEMES,
  getDefaultBindingForItem,
  getSpreadPair,
  type FlipbookBindingTheme,
  type FlipbookSoundPreset,
  type FlipbookTransitionPreset,
} from '@/lib/flipbookPages';
import { playFlipbookSfx } from '@/lib/flipbookSound';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import type { LibraryItem } from '@/lib/types';

const Flipbook3DViewport = dynamic(
  () => import('./Flipbook3DViewport').then((mod) => mod.Flipbook3DViewport),
  { ssr: false },
);

export function Flipbook3DModal({
  item,
  onClose,
  onSwitchClassic,
}: {
  item: LibraryItem | null;
  onClose: () => void;
  onSwitchClassic?: (item: LibraryItem) => void;
}) {
  if (!item) return null;
  return (
    <Flipbook3DInner
      key={item.id}
      item={item}
      onClose={onClose}
      onSwitchClassic={onSwitchClassic}
    />
  );
}

function Flipbook3DInner({
  item,
  onClose,
  onSwitchClassic,
}: {
  item: LibraryItem;
  onClose: () => void;
  onSwitchClassic?: (item: LibraryItem) => void;
}) {
  const { lang, setProgress } = useLibrary();
  const isMangaDefaultRtl = item.category === 'manga' || item.readingDirection === 'rtl';

  const pages = useMemo(() => buildFlipbookPages(item, lang), [item, lang]);
  const totalSpreads = Math.max(1, Math.ceil(pages.length / 2));

  const [spreadIndex, setSpreadIndex] = useState(0);
  const [visitedSpreads, setVisitedSpreads] = useState<number[]>([0]);
  const [rtl, setRtl] = useState(isMangaDefaultRtl);
  const [zoomedIn, setZoomedIn] = useState(false);
  const [binding, setBinding] = useState<FlipbookBindingTheme>(() =>
    getDefaultBindingForItem(item),
  );
  const [transitionPreset, setTransitionPreset] =
    useState<FlipbookTransitionPreset>('curl-classic');
  const [soundPreset, setSoundPreset] = useState<FlipbookSoundPreset>('paper-crisp');
  const [muted, setMuted] = useState(false);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [viewportReady, setViewportReady] = useState(false);

  const currentPair = useMemo(
    () => getSpreadPair(pages, spreadIndex, rtl),
    [pages, spreadIndex, rtl],
  );
  const xpStats = useMemo(
    () => calculateReadingXp(visitedSpreads, totalSpreads),
    [visitedSpreads, totalSpreads],
  );

  useEffect(() => {
    setProgress(item.id, xpStats.progressPct);
  }, [item.id, xpStats.progressPct, setProgress]);

  const goToSpread = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(totalSpreads - 1, nextIdx));
      if (clamped === spreadIndex) return;
      setSpreadIndex(clamped);
      setVisitedSpreads((prev) => (prev.includes(clamped) ? prev : [...prev, clamped]));
      playFlipbookSfx(soundPreset, muted);
    },
    [spreadIndex, totalSpreads, soundPreset, muted],
  );

  const handleFlipNext = useCallback(() => {
    goToSpread(spreadIndex + 1);
  }, [goToSpread, spreadIndex]);

  const handleFlipPrev = useCallback(() => {
    goToSpread(spreadIndex - 1);
  }, [goToSpread, spreadIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (rtl) handleFlipPrev();
        else handleFlipNext();
      } else if (e.key === 'ArrowLeft') {
        if (rtl) handleFlipNext();
        else handleFlipPrev();
      } else if (e.key === 'z' || e.key === 'Z') {
        setZoomedIn((z) => !z);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, rtl, handleFlipNext, handleFlipPrev]);

  const handleReady = useCallback(() => {
    setViewportReady(true);
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Studio Flipbook 3D — ${item.title}`}
      data-testid="flipbook-3d-modal"
      data-ready={viewportReady ? 'true' : 'false'}
      className="fixed inset-0 z-50 flex flex-col bg-[#14171F] text-slate-100"
    >
      {/* Full-bleed isolated WebGL canvas layer (NO backdrop-blur over WebGL!) */}
      <div className="relative flex-1 overflow-hidden">
        <Flipbook3DViewport
          item={item}
          pages={pages}
          spreadIndex={spreadIndex}
          rtl={rtl}
          zoomedIn={zoomedIn}
          binding={binding}
          transitionPreset={transitionPreset}
          onFlipNext={handleFlipNext}
          onFlipPrev={handleFlipPrev}
          onReady={handleReady}
        />

        {/* Top Bar Overlay — Minimal solid studio bar, leaves center 3D book unobstructed */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-4">
          <div className="pointer-events-auto flex min-w-0 max-w-md flex-col rounded-xl border border-[#2A303E] bg-[#12151C]/95 px-3.5 py-2.5 shadow-lg">
            <div className="flex items-center gap-2 font-mono text-[11px] text-amber-300/90">
              <span>INKFRAME 3D STUDIO</span>
              <span>·</span>
              <span className="tabular-nums">{item.accessionNumber}</span>
            </div>
            <h2 className="mt-0.5 truncate font-display text-sm font-semibold text-white">
              {item.title}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
              {lang === 'id' ? 'Bentang' : 'Spread'} {currentPair.spreadIndex + 1}/{totalSpreads} ·{' '}
              {currentPair.leftPage?.pageNumberLabel ?? '—'} /{' '}
              {currentPair.rightPage?.pageNumberLabel ?? '—'} ·{' '}
              <span className="text-emerald-300">+{xpStats.xp} XP</span> ({xpStats.progressPct}%)
            </p>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            {onSwitchClassic && (
              <button
                type="button"
                onClick={() => onSwitchClassic(item)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#2A303E] bg-[#12151C]/95 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#1C212C] whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Pembaca 2D Klasik' : 'Classic 2D Reader'}</span>
              </button>
            )}
            <a
              href={VZ_ECOSYSTEM_LINKS.inkframeFlipbook}
              target="_blank"
              rel="noopener noreferrer"
              title="InkFrame Flipbook 3D · inkframeflipbook.game.vz.gay"
              className="hidden md:inline-flex items-center gap-1 rounded-lg border border-[#2A303E] bg-[#12151C]/95 px-3 py-2 font-mono text-[11px] text-slate-300 hover:bg-[#1C212C] hover:text-white whitespace-nowrap"
            >
              <span>InkFrame 3D</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'id' ? 'Tutup Studio Flipbook 3D' : 'Close 3D Flipbook Studio'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A303E] bg-[#12151C]/95 text-slate-200 hover:bg-[#1C212C] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Bottom Collapsible Control Dock (Centered, Single HUD Cluster, No backdrop-blur) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center px-3 sm:bottom-4">
          <div className="pointer-events-auto w-full max-w-3xl rounded-2xl border border-[#2A303E] bg-[#12151C]/95 shadow-2xl">
            {/* Primary Navigation Row (Always Accessible) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
              {/* Flip Controls respecting RTL vs LTR */}
              <div className="flex items-center gap-1.5">
                {rtl ? (
                  <>
                    <button
                      type="button"
                      data-testid="flipbook-next-btn"
                      disabled={spreadIndex >= totalSpreads - 1}
                      onClick={handleFlipNext}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-200 disabled:opacity-35 whitespace-nowrap"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'id' ? 'Balik Berikutnya (RTL)' : 'Next Spread (RTL)'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="flipbook-prev-btn"
                      disabled={spreadIndex <= 0}
                      onClick={handleFlipPrev}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E3545] bg-[#191E28] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#232A38] disabled:opacity-35 whitespace-nowrap"
                    >
                      <span>{lang === 'id' ? 'Sebelumnya' : 'Previous'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      data-testid="flipbook-prev-btn"
                      disabled={spreadIndex <= 0}
                      onClick={handleFlipPrev}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E3545] bg-[#191E28] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#232A38] disabled:opacity-35 whitespace-nowrap"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{lang === 'id' ? 'Sebelumnya' : 'Previous'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="flipbook-next-btn"
                      disabled={spreadIndex >= totalSpreads - 1}
                      onClick={handleFlipNext}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-200 disabled:opacity-35 whitespace-nowrap"
                    >
                      <span>{lang === 'id' ? 'Balik Halaman' : 'Flip Page'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>

              {/* Camera Zoom, Audio, and Dock Collapse Toggle */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="flipbook-zoom-btn"
                  onClick={() => setZoomedIn((z) => !z)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap ${
                    zoomedIn
                      ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                      : 'border-[#2E3545] bg-[#191E28] text-slate-200 hover:bg-[#232A38]'
                  }`}
                >
                  {zoomedIn ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                  <span>{zoomedIn ? (lang === 'id' ? 'Meja Studio' : 'Desk View') : (lang === 'id' ? 'Zoom Baca' : 'Zoom Read')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Aktifkan suara balik halaman' : 'Bisukan suara balik halaman'}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2E3545] bg-[#191E28] text-slate-200 hover:bg-[#232A38]"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  data-testid="flipbook-dock-toggle"
                  onClick={() => setDockExpanded((e) => !e)}
                  aria-expanded={dockExpanded}
                  aria-label={dockExpanded ? 'Sembunyikan opsi studio' : 'Tampilkan opsi studio'}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2E3545] bg-[#191E28] px-2.5 py-2 text-xs font-medium text-slate-300 hover:bg-[#232A38] whitespace-nowrap"
                >
                  <span>{dockExpanded ? (lang === 'id' ? 'Ringkas' : 'Compact') : (lang === 'id' ? 'Opsi' : 'Options')}</span>
                  {dockExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* Collapsible Studio Customization Row (Binding, Transition, SFX, RTL/LTR) */}
            {dockExpanded && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#232936] px-3 py-2.5 text-xs sm:px-4">
                {/* Hardcover Binding Swatches */}
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-400">
                    {lang === 'id' ? 'Jilid:' : 'Binding:'}
                  </span>
                  <div className="flex items-center gap-1.5" role="group" aria-label="Pilih gaya jilid buku">
                    {(Object.keys(FLIPBOOK_BINDING_THEMES) as FlipbookBindingTheme[]).map((key) => {
                      const cfg = FLIPBOOK_BINDING_THEMES[key];
                      const active = binding === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setBinding(key)}
                          title={cfg.label[lang]}
                          aria-label={cfg.label[lang]}
                          className={`h-6 w-6 rounded-md border-2 transition-transform ${
                            active ? 'scale-110 border-amber-400' : 'border-slate-600 hover:border-slate-300'
                          }`}
                          style={{ backgroundColor: cfg.coverHex }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Page Turn Physics Preset & Audio Preset */}
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="flipbook-transition-select" className="sr-only">
                    Gaya animasi balik halaman
                  </label>
                  <select
                    id="flipbook-transition-select"
                    value={transitionPreset}
                    onChange={(e) =>
                      setTransitionPreset(e.target.value as FlipbookTransitionPreset)
                    }
                    className="rounded-lg border border-[#2E3545] bg-[#191E28] px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
                  >
                    <option value="curl-classic">Curl Classic</option>
                    <option value="slide-snap">Slide Snap</option>
                    <option value="fade-cinematic">Cinematic Loft</option>
                    <option value="zoom-focus">Deep Arch</option>
                  </select>

                  <label htmlFor="flipbook-sfx-select" className="sr-only">
                    Efek suara halaman
                  </label>
                  <select
                    id="flipbook-sfx-select"
                    value={soundPreset}
                    onChange={(e) => setSoundPreset(e.target.value as FlipbookSoundPreset)}
                    className="rounded-lg border border-[#2E3545] bg-[#191E28] px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
                  >
                    <option value="paper-crisp">SFX: Paper Crisp</option>
                    <option value="wood-tap">SFX: Desk Tap</option>
                    <option value="chime-soft">SFX: Soft Chime</option>
                    <option value="silent">SFX: Silent</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setRtl((r) => !r)}
                    className="rounded-lg border border-[#2E3545] bg-[#191E28] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 hover:bg-[#232A38] whitespace-nowrap"
                  >
                    {rtl ? 'RTL ←' : 'LTR →'}
                  </button>
                </div>

                {/* Quick Gesture Hint */}
                <p className="hidden lg:flex items-center gap-1 font-mono text-[11px] text-slate-400">
                  <Sparkles className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  <span>
                    {lang === 'id'
                      ? 'Klik halaman 3D untuk membalik · Seret untuk putar kamera'
                      : 'Click 3D page to flip · Drag to orbit studio camera'}
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
