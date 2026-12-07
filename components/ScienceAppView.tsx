'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Box,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  GraduationCap,
} from 'lucide-react';
import { BookReaderModal } from './BookReaderModal';
import { CoverArtwork } from './CoverArtwork';
import { Flipbook3DModal } from './Flipbook3DModal';
import { useLibrary } from './LibraryProvider';
import { PortalSubAppLink } from './PortalSubAppLink';
import { WRITING_CLASSES } from '@/lib/catalogData';
import { VZ_JOURNAL_EXTERNAL } from '@/lib/hostRouter';
import { datasetToCsv, formatCitation } from '@/lib/libraryEngine';
import type { CitationStyle, LibraryItem } from '@/lib/types';

export function ScienceAppView() {
  const { lang, items, savedIds, toggleSaved } = useLibrary();
  const scienceItems = useMemo(
    () => items.filter((item) => item.category === 'science'),
    [items],
  );
  const datasetItems = useMemo(
    () => scienceItems.filter((item) => Boolean(item.dataset)),
    [scienceItems],
  );

  const [activePaper, setActivePaper] = useState<LibraryItem | null>(null);
  const [activeFlipbook, setActiveFlipbook] = useState<LibraryItem | null>(null);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(
    datasetItems[0]?.id ?? '',
  );
  const [selectedCiteItemId, setSelectedCiteItemId] = useState<string>(
    scienceItems[0]?.id ?? items[0]?.id ?? '',
  );
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('apa');
  const [copiedCite, setCopiedCite] = useState(false);

  const activeDatasetItem =
    datasetItems.find((item) => item.id === selectedDatasetId) ?? datasetItems[0] ?? null;

  const activeCiteItem =
    items.find((item) => item.id === selectedCiteItemId) ?? scienceItems[0] ?? items[0] ?? null;

  const formattedCitation = activeCiteItem
    ? formatCitation(activeCiteItem, citationStyle)
    : '';

  const handleDownloadCsv = () => {
    if (!activeDatasetItem?.dataset) return;
    const csv = datasetToCsv(activeDatasetItem.dataset);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeDatasetItem.dataset.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyCitation = async () => {
    if (!formattedCitation) return;
    try {
      await navigator.clipboard.writeText(formattedCitation);
    } catch {
      // Clipboard may be unavailable in restricted sandboxes
    }
    setCopiedCite(true);
    setTimeout(() => setCopiedCite(false), 1800);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6 sm:pt-10">
      <PortalSubAppLink
        subApp="hub"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{lang === 'id' ? 'Kembali ke Portal VZ Library' : 'Back to VZ Library Hub'}</span>
      </PortalSubAppLink>

      {/* Header */}
      <div className="mt-5 flex flex-col gap-6 border-b border-slate-200 pb-8 dark:border-[#232732] lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            science.vz.gay · knowledge.vz.gay · {lang === 'id' ? 'Bagian dari VZ Library & VZ Edu' : 'Part of VZ Library & VZ Edu'}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl text-balance">
            VZ Science & Knowledge
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Pusat riset akses terbuka, pratinjau dataset CSV/XLSX kolaboratif (termasuk data ekologi VZ Green dan referensi kebugaran VZ Fit & Health), generator sitasi VZ Cite, serta Kelas Kepenulisan.'
              : 'Open-access research center featuring inspectable CSV/XLSX datasets (including VZ Green ecology and VZ Fit & Health benchmarks), VZ Cite citation exports, and Writing Classes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href={VZ_JOURNAL_EXTERNAL.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#191E28] whitespace-nowrap"
          >
            <span>VZ Journal (OJS · Coming Soon)</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <Link
            href="/submit?category=science"
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 whitespace-nowrap"
          >
            {lang === 'id' ? 'Kirim Naskah & Dataset' : 'Submit Paper & Dataset'}
          </Link>
        </div>
      </div>

      {/* Section 1: Open-Science Monographs & Studies */}
      <section aria-labelledby="science-papers-heading" className="mt-10">
        <h2
          id="science-papers-heading"
          className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white"
        >
          {lang === 'id' ? 'Arsip Riset & Monograf Terbuka' : 'Open Research & Monographs'}
        </h2>
        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
          {scienceItems.map((item, idx) => {
            const isSaved = savedIds.has(item.id);
            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-[#232732] dark:bg-[#13161C]"
              >
                <CoverArtwork item={item} aspectClass="aspect-[16/9]" priority={idx === 0} />
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.accessionNumber} · {item.isbnOrDoi ?? 'Open Access'} · {item.formats.join(' / ')}
                    </p>
                    <h3 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {item.author} · {item.year}
                    </p>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.summary[lang]}
                    </p>
                  </div>
                  <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4 dark:border-[#1E232E]">
                    <button
                      type="button"
                      onClick={() => setActivePaper(item)}
                      className="flex-1 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 whitespace-nowrap"
                    >
                      {lang === 'id' ? 'Baca Kajian Lengkap' : 'Read Full Study'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveFlipbook(item)}
                      aria-label={`Buka '${item.title}' di Flipbook 3D`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:border-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200 dark:hover:border-blue-500 dark:hover:bg-blue-950/50 dark:hover:text-blue-300 whitespace-nowrap"
                    >
                      <Box className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flipbook 3D</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSaved(item.id)}
                      aria-label={isSaved ? `Hapus '${item.title}' dari rak` : `Simpan '${item.title}' ke rak`}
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
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 2: Interactive Open Dataset Inspector (CSV/XLSX) */}
      {activeDatasetItem?.dataset && (
        <section
          aria-labelledby="dataset-inspector-heading"
          className="mt-14 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span className="font-mono text-xs">
                  {activeDatasetItem.dataset.filename} · {activeDatasetItem.dataset.license}
                </span>
              </div>
              <h2
                id="dataset-inspector-heading"
                className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white"
              >
                {lang === 'id' ? 'Inspektor Dataset Terbuka (CSV / XLSX)' : 'Open Dataset Inspector (CSV / XLSX)'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Pilih dataset terbuka"
                className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0E1117]"
              >
                {datasetItems.map((ds) => (
                  <button
                    key={ds.id}
                    type="button"
                    role="tab"
                    aria-selected={activeDatasetItem.id === ds.id}
                    onClick={() => setSelectedDatasetId(ds.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      activeDatasetItem.id === ds.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {ds.sourceEcosystem === 'vzgreen'
                      ? 'VZ Green · Mangrove'
                      : 'VZ Fit & Health · Ergonomi'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Unduh CSV' : 'Download CSV'}</span>
              </button>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto rounded-lg border border-slate-200 dark:border-[#232732]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-300">
                  {activeDatasetItem.dataset.columns.map((col) => (
                    <th
                      key={col.key}
                      className={`px-4 py-3 font-semibold whitespace-nowrap ${
                        col.numeric ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.label}
                      {col.unit ? ` (${col.unit})` : ''}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                {activeDatasetItem.dataset.rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#191E28]/60"
                  >
                    {activeDatasetItem.dataset?.columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-slate-700 dark:text-slate-300 ${
                          col.numeric ? 'text-right font-mono tabular-nums' : ''
                        }`}
                      >
                        {row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Section 3: Academic Citation Studio (VZ Cite compatible) */}
      <section
        aria-labelledby="citation-studio-heading"
        className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              VZ Cite Compatible · APA 7 · IEEE · MLA 9 · Chicago · BibTeX · RIS
            </p>
            <h2
              id="citation-studio-heading"
              className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            >
              {lang === 'id' ? 'Generator Sitasi & Referensi Akademik' : 'Academic Citation & Reference Studio'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="science-cite-item" className="sr-only">
              Pilih karya untuk dikutip
            </label>
            <select
              id="science-cite-item"
              value={activeCiteItem?.id ?? ''}
              onChange={(e) => setSelectedCiteItemId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.accessionNumber} — {it.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          role="group"
          aria-label="Pilih gaya sitasi"
          className="mt-4 flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-[#0E1117]"
        >
          {(
            [
              { id: 'apa', label: 'APA 7th' },
              { id: 'ieee', label: 'IEEE' },
              { id: 'mla', label: 'MLA 9th' },
              { id: 'chicago', label: 'Chicago' },
              { id: 'bibtex', label: 'BibTeX' },
              { id: 'ris', label: 'RIS' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setCitationStyle(st.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                citationStyle === st.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <pre
          data-testid="citation-output"
          className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200 whitespace-pre-wrap"
        >
          {formattedCitation}
        </pre>

        <div className="mt-3 flex items-center justify-end">
          <button
            type="button"
            onClick={handleCopyCitation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#191E28] dark:text-slate-200"
          >
            {copiedCite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCite ? (lang === 'id' ? 'Sitasi Tersalin' : 'Copied') : (lang === 'id' ? 'Salin Sitasi' : 'Copy Citation')}</span>
          </button>
        </div>
      </section>

      {/* Section 4: Writing Classes (Kelas Kepenulisan — VZ Edu & VZ Desk) */}
      <section aria-labelledby="writing-classes-heading" className="mt-14">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <GraduationCap className="h-4 w-4" aria-hidden="true" />
          <span className="font-mono text-xs">VZ Edu · VZ Desk Templates</span>
        </div>
        <h2
          id="writing-classes-heading"
          className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
        >
          {lang === 'id' ? 'Kelas Kepenulisan & Kurikulum Terbuka' : 'Writing Classes & Open Curriculum'}
        </h2>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
          {WRITING_CLASSES.map((course) => (
            <div
              key={course.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-[#232732] dark:bg-[#13161C]"
            >
              <div>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {course.duration} · {course.level[lang]}
                </p>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  {course.title[lang]}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {course.summary[lang]}
                </p>
                <p className="mt-3 text-xs text-slate-700 dark:text-slate-300">
                  <span className="font-semibold">{lang === 'id' ? 'Luaran:' : 'Deliverable:'}</span>{' '}
                  {course.deliverable[lang]}
                </p>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-[#1E232E]">
                <Link
                  href="/submit?tab=vzdesk"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  <span>{lang === 'id' ? 'Gunakan Template VZ Desk' : 'Use VZ Desk Template'}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      <BookReaderModal
        item={activePaper}
        onClose={() => setActivePaper(null)}
        onOpenFlipbook3D={(it) => {
          setActivePaper(null);
          setActiveFlipbook(it);
        }}
      />
      <Flipbook3DModal
        item={activeFlipbook}
        onClose={() => setActiveFlipbook(null)}
        onSwitchClassic={(it) => {
          setActiveFlipbook(null);
          setActivePaper(it);
        }}
      />
    </div>
  );
}
