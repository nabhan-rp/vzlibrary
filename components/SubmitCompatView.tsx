'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Download,
  FileArchive,
  FileText,
  FileUp,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useLibrary } from './LibraryProvider';
import { PortalSubAppLink } from './PortalSubAppLink';
import {
  buildVzBuilderEmbedSnippet,
  parseVzDeskMarkdown,
  validateAndBuildSubmission,
} from '@/lib/libraryEngine';
import {
  createSampleVzDocPackageBytes,
  parseVzUploadFile,
  VZ_FILE_INPUT_ACCEPT,
  type ParsedVzImportResult,
} from '@/lib/vzPackageParser';
import type { CatalogCategory, LibraryItem, SourceEcosystem } from '@/lib/types';

type SubmitTab = 'submit' | 'vzdesk' | 'vzbuilder';

const SAMPLE_VZDESK_MARKDOWN = `---
title: Panduan Praktis Konservasi Air Hujan Perkotaan
subtitle: Naskah Ekspor VZ Docs untuk Katalog Terbuka VZ Library
author: Farhan Aditya
category: books
subjects:
  - Ekologi Perkotaan
  - Konservasi
  - Infrastruktur Hijau
isbn: ISBN 978-623-8910-88-3
summary: Panduan teknis pemanenan air hujan skala rumah tangga dan taman kota yang disusun bersama komunitas VZ Green di VZ Desk.
---

# Panduan Praktis Konservasi Air Hujan Perkotaan

Pengelolaan limpasan air hujan di kawasan padat penduduk dapat dimulai dari penampungan talang sederhana yang dilengkapi penyaring sedimen berlapis kerikil dan karbon aktif.

Integrasi sensor ketinggian air berdaya rendah memungkinkan pencatatan volume tersimpan secara transparan untuk mendukung laporan lingkungan komunitas.`;

export function SubmitCompatView() {
  const searchParams = useSearchParams();
  const { lang, items, addItem } = useLibrary();

  const [activeTab, setActiveTab] = useState<SubmitTab>(() => {
    const tabParam = searchParams.get('tab');
    return tabParam === 'vzdesk' || tabParam === 'vzbuilder' || tabParam === 'submit'
      ? tabParam
      : 'submit';
  });
  const [title, setTitle] = useState(() => searchParams.get('title') ?? '');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState(() => searchParams.get('author') ?? '');
  const [category, setCategory] = useState<CatalogCategory>(() => {
    const catParam = searchParams.get('category');
    return catParam === 'books' || catParam === 'comic' || catParam === 'manga' || catParam === 'science'
      ? catParam
      : 'books';
  });
  const [summary, setSummary] = useState('');
  const [contentBody, setContentBody] = useState('');
  const [isbnOrDoi, setIsbnOrDoi] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [importedFormats, setImportedFormats] = useState<string[]>([]);
  const [importedSourceUrl, setImportedSourceUrl] = useState<string>('');
  const [sourceEcosystem, setSourceEcosystem] = useState<SourceEcosystem>(() => {
    const sourceParam = searchParams.get('source');
    return sourceParam === 'vzdesk' || sourceParam === 'vzbuilder' ? sourceParam : 'direct';
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [submittedItem, setSubmittedItem] = useState<LibraryItem | null>(null);
  const [serverError, setServerError] = useState('');

  // VZ Desk markdown + `.vz*` file uploader state
  const [deskMarkdown, setDeskMarkdown] = useState(SAMPLE_VZDESK_MARKDOWN);
  const [deskImportNotice, setDeskImportNotice] = useState('');
  const [deskError, setDeskError] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isDirectPublishing, setIsDirectPublishing] = useState(false);
  const [uploadedFileRef, setUploadedFileRef] = useState<File | null>(null);
  const [parsedVzFile, setParsedVzFile] = useState<ParsedVzImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // VZ Builder embed generator state
  const [embedItemId, setEmbedItemId] = useState<string>(items[0]?.id ?? '');
  const [embedMode, setEmbedMode] = useState<'card' | 'reader' | 'citation'>('card');
  const [embedTheme, setEmbedTheme] = useState<'light' | 'dark' | 'auto'>('auto');
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const liveMarkdownPreview = useMemo(() => {
    if (!deskMarkdown.trim()) return null;
    return parseVzDeskMarkdown(deskMarkdown);
  }, [deskMarkdown]);

  const selectedEmbedItem = useMemo(
    () => items.find((it) => it.id === embedItemId) ?? items[0] ?? null,
    [items, embedItemId],
  );

  const embedSnippet = useMemo(() => {
    if (!selectedEmbedItem) return '';
    return buildVzBuilderEmbedSnippet({
      item: selectedEmbedItem,
      mode: embedMode,
      theme: embedTheme,
      origin: 'https://library.vz.gay',
    });
  }, [selectedEmbedItem, embedMode, embedTheme]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');

    const payload = {
      title,
      subtitle,
      author,
      category,
      summary,
      contentBody,
      isbnOrDoi,
      formats: importedFormats.length > 0 ? importedFormats : undefined,
      sourceUrl: importedSourceUrl || undefined,
      subjects: subjectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      sourceEcosystem,
    };

    const localValidation = validateAndBuildSubmission(payload);
    if (!localValidation.ok) {
      setFieldErrors(localValidation.errors);
      setSubmitStatus('error');
      return;
    }

    setFieldErrors({});
    setSubmitStatus('submitting');

    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        item?: LibraryItem;
        errors?: Record<string, string>;
        error?: string;
      };

      if (!res.ok || !json.ok || !json.item) {
        setFieldErrors(json.errors ?? {});
        setServerError(json.error || 'Validasi gagal. Periksa kembali isian formulir.');
        setSubmitStatus('error');
        return;
      }

      addItem(json.item);
      setSubmittedItem(json.item);
      setSubmitStatus('success');
      setDeskImportNotice('');
      setTitle('');
      setSubtitle('');
      setAuthor('');
      setSummary('');
      setContentBody('');
      setIsbnOrDoi('');
      setSubjectsText('');
      setImportedFormats([]);
      setImportedSourceUrl('');
      setSourceEcosystem('direct');
    } catch {
      setServerError('Gagal menghubungi server pengiriman. Coba lagi sesaat lagi.');
      setSubmitStatus('error');
    }
  };

  const applyParsedToForm = (parsed: {
    title: string;
    subtitle: string;
    author: string;
    category: CatalogCategory;
    summary: string;
    body: string;
    subjects: string[];
    isbnOrDoi: string;
    formats?: string[];
    sourceUrl?: string;
    notice: string;
  }) => {
    setTitle(parsed.title);
    setSubtitle(parsed.subtitle);
    setAuthor(parsed.author);
    setCategory(parsed.category);
    setSummary(parsed.summary);
    setContentBody(parsed.body);
    setIsbnOrDoi(parsed.isbnOrDoi);
    setSubjectsText(parsed.subjects.join(', '));
    setImportedFormats(parsed.formats ?? []);
    setImportedSourceUrl(parsed.sourceUrl ?? '');
    setSourceEcosystem('vzdesk');
    setFieldErrors({});
    setServerError('');
    setSubmitStatus('idle');
    setDeskImportNotice(parsed.notice);
    setActiveTab('submit');
  };

  const handleImportFromDeskMarkdown = () => {
    setDeskError('');
    if (!deskMarkdown.trim()) {
      setDeskError(
        lang === 'id'
          ? 'Tempelkan naskah Markdown + YAML terlebih dahulu sebelum mengurai.'
          : 'Please paste Markdown + YAML content before parsing.',
      );
      return;
    }

    const parsed = parseVzDeskMarkdown(deskMarkdown);
    if (!parsed.title && parsed.body.length < 20) {
      setDeskError(
        lang === 'id'
          ? 'Naskah Markdown terlalu singkat atau tidak memuat judul maupun isi yang dapat dibaca.'
          : 'Markdown content is too short or missing readable title/body.',
      );
      return;
    }

    applyParsedToForm({
      ...parsed,
      formats: ['MD', 'EPUB', 'PDF'],
      notice:
        lang === 'id'
          ? 'Naskah Markdown + YAML dari VZ Desk berhasil diurai ke formulir publikasi. Silakan tinjau lalu klik Terbitkan ke VZ Library.'
          : 'VZ Desk Markdown + YAML parsed into the submission form. Review and click Publish to VZ Library.',
    });
  };

  const processSelectedFile = async (file: File) => {
    setDeskError('');
    setParsedVzFile(null);
    setUploadedFileRef(null);
    setIsParsingFile(true);

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = await parseVzUploadFile(bytes, file.name);
      setParsedVzFile(parsed);
      setUploadedFileRef(file);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : lang === 'id'
            ? 'Berkas tidak dapat dibaca sebagai paket .vz* atau Markdown.'
            : 'Unable to parse the uploaded .vz* or Markdown file.';
      setDeskError(msg);
    } finally {
      setIsParsingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleLoadParsedVzToForm = () => {
    if (!parsedVzFile) return;
    applyParsedToForm({
      title: parsedVzFile.title,
      subtitle: parsedVzFile.subtitle,
      author: parsedVzFile.author,
      category: parsedVzFile.category,
      summary: parsedVzFile.summary,
      body: parsedVzFile.body,
      subjects: parsedVzFile.subjects,
      isbnOrDoi: parsedVzFile.isbnOrDoi,
      formats: parsedVzFile.formats,
      sourceUrl: parsedVzFile.sourceUrl,
      notice:
        lang === 'id'
          ? `Berkas "${parsedVzFile.fileName}" (${parsedVzFile.detectedApp}) berhasil diurai ke formulir. Periksa isian lalu klik Terbitkan ke VZ Library.`
          : `File "${parsedVzFile.fileName}" (${parsedVzFile.detectedApp}) parsed into the form. Review and click Publish to VZ Library.`,
    });
  };

  const handleDirectPublishVzFile = async () => {
    if (!uploadedFileRef) return;
    setDeskError('');
    setIsDirectPublishing(true);

    try {
      const formData = new FormData();
      formData.append('file', uploadedFileRef, uploadedFileRef.name);

      const res = await fetch('/api/compat/vzdesk', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        item?: LibraryItem;
        error?: string;
        errors?: Record<string, string>;
      };

      if (!res.ok || !json.ok || !json.item) {
        const detail = json.errors ? Object.values(json.errors).join(' ') : '';
        setDeskError(
          [json.error || 'Gagal menerbitkan berkas .vz* langsung ke server.', detail]
            .filter(Boolean)
            .join(' '),
        );
        return;
      }

      addItem(json.item);
      setSubmittedItem(json.item);
      setSubmitStatus('success');
      setDeskImportNotice('');
      setParsedVzFile(null);
      setUploadedFileRef(null);
      setActiveTab('submit');
    } catch {
      setDeskError('Gagal mengirim berkas ke /api/compat/vzdesk. Coba lagi sesaat lagi.');
    } finally {
      setIsDirectPublishing(false);
    }
  };

  const handleDownloadSampleVzDoc = async () => {
    try {
      const sample = await createSampleVzDocPackageBytes();
      const copy = new Uint8Array(sample.bytes.byteLength);
      copy.set(sample.bytes);
      const blob = new Blob([copy.buffer], { type: 'application/vnd.vzdesk.docs+zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sample.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setDeskError('Gagal membuat berkas contoh .vzdoc.');
    }
  };

  const handleCopyEmbed = async () => {
    if (!embedSnippet) return;
    try {
      await navigator.clipboard.writeText(embedSnippet);
    } catch {
      // ignore clipboard restriction
    }
    setCopiedEmbed(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedEmbed(false), 1800);
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 pt-8 pb-12 sm:px-6 sm:pt-10">
      <PortalSubAppLink
        subApp="hub"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{lang === 'id' ? 'Kembali ke Portal VZ Library' : 'Back to VZ Library Hub'}</span>
      </PortalSubAppLink>

      <div className="mt-5 border-b border-slate-200 pb-6 dark:border-[#232732]">
        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
          POST /api/submissions · POST /api/compat/vzdesk (.vz* & MD) · GET /api/compat/vzbuilder
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {lang === 'id' ? 'Publikasi Karya & Integrasi Ekosistem' : 'Publish Work & Ecosystem Integration'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {lang === 'id'
            ? 'Kirim buku, komik, manga, atau kajian sains langsung ke katalog VZ Library, unggah paket .vz* atau naskah Markdown + YAML dari VZ Desk, atau buat kode sematan untuk VZ Builder dan Go-Blog.'
            : 'Submit books, comics, manga, or open-science studies into VZ Library, upload .vz* packages or Markdown + YAML from VZ Desk, or generate embed snippets for VZ Builder and Go-Blog.'}
        </p>

        {/* Functional Tab Selector */}
        <div
          role="tablist"
          aria-label="Mode publikasi dan integrasi"
          className="mt-5 inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#13161C]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'submit'}
            onClick={() => setActiveTab('submit')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              activeTab === 'submit'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'id' ? 'Formulir Kirim Karya' : 'Submit Work Form'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'vzdesk'}
            onClick={() => setActiveTab('vzdesk')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              activeTab === 'vzdesk'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'id' ? 'Impor dari VZ Desk (.vz* / MD)' : 'Import from VZ Desk (.vz* / MD)'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'vzbuilder'}
            onClick={() => setActiveTab('vzbuilder')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap ${
              activeTab === 'vzbuilder'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#232732] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'id' ? 'Sematan VZ Builder' : 'VZ Builder Embeds'}</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Validated Submission Form */}
      {activeTab === 'submit' && (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
          {deskImportNotice && (
            <div className="mb-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              {deskImportNotice}
              {importedFormats.length > 0 && (
                <p className="mt-1 font-mono text-[11px] opacity-85">
                  Format terdeteksi: {importedFormats.join(' · ')}
                </p>
              )}
            </div>
          )}

          {submitStatus === 'success' && submittedItem && (
            <div
              role="status"
              data-testid="publish-success-banner"
              className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              <p className="font-semibold">
                {lang === 'id'
                  ? `Berhasil diterbitkan: "${submittedItem.title}" (${submittedItem.accessionNumber})`
                  : `Published successfully: "${submittedItem.title}" (${submittedItem.accessionNumber})`}
              </p>
              <p className="mt-1 text-xs opacity-90">
                {lang === 'id'
                  ? 'Karya kini langsung tampil di portal VZ Library dan sub-aplikasi tujuan (siap dibaca di Pembaca 2D maupun Flipbook 3D).'
                  : 'Your work is now live in the VZ Library hub and target sub-application (readable in both 2D Reader and 3D Flipbook).'}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <PortalSubAppLink
                  subApp={submittedItem.category}
                  className="text-xs font-semibold underline"
                >
                  {lang === 'id'
                    ? `Lihat di VZ ${submittedItem.category[0].toUpperCase() + submittedItem.category.slice(1)}`
                    : `View in VZ ${submittedItem.category[0].toUpperCase() + submittedItem.category.slice(1)}`}
                </PortalSubAppLink>
                <PortalSubAppLink subApp="hub" className="text-xs font-semibold underline">
                  {lang === 'id' ? 'Kembali ke Katalog Utama' : 'Return to Main Catalog'}
                </PortalSubAppLink>
              </div>
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sub-title"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {lang === 'id' ? 'Judul Karya *' : 'Work Title *'}
                </label>
                <input
                  id="sub-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Monograf Ekologi Pesisir"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                />
                {fieldErrors.title && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="sub-author"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {lang === 'id' ? 'Penulis / Kreator *' : 'Author / Creator *'}
                </label>
                <input
                  id="sub-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Nama penulis atau studio"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                />
                {fieldErrors.author && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.author}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="sub-category"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {lang === 'id' ? 'Sub-Aplikasi Tujuan *' : 'Target Sub-App *'}
                </label>
                <select
                  id="sub-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CatalogCategory)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                >
                  <option value="books">VZ Books (books.vz.gay)</option>
                  <option value="comic">VZ Comic (comic.vz.gay)</option>
                  <option value="manga">VZ Manga (manga.vz.gay)</option>
                  <option value="science">VZ Science & Knowledge (science.vz.gay)</option>
                </select>
                {fieldErrors.category && (
                  <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                    {fieldErrors.category}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="sub-isbn"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  ISBN / DOI ({lang === 'id' ? 'Opsional' : 'Optional'})
                </label>
                <input
                  id="sub-isbn"
                  type="text"
                  value={isbnOrDoi}
                  onChange={(e) => setIsbnOrDoi(e.target.value)}
                  placeholder="ISBN 978-... / 10.5281/..."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="sub-source"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {lang === 'id' ? 'Sumber Ekosistem' : 'Ecosystem Source'}
                </label>
                <select
                  id="sub-source"
                  value={sourceEcosystem}
                  onChange={(e) => setSourceEcosystem(e.target.value as SourceEcosystem)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                >
                  <option value="direct">Langsung (VZ Library)</option>
                  <option value="vzdesk">VZ Desk (desk.vz.gay)</option>
                  <option value="vzbuilder">VZ Builder / Go-Blog</option>
                  <option value="vzgreen">VZ Green (green.vz.gay)</option>
                  <option value="vzfithealth">VZ Fit & Health (fit.vz.gay)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sub-subtitle"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {lang === 'id' ? 'Subjudul (Opsional)' : 'Subtitle (Optional)'}
                </label>
                <input
                  id="sub-subtitle"
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Edisi, seri, atau keterangan singkat"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="sub-subjects"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {lang === 'id' ? 'Subjek / Topik (pisahkan koma)' : 'Subjects (comma-separated)'}
                </label>
                <input
                  id="sub-subjects"
                  type="text"
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  placeholder="Literasi, Sejarah, Sains Terbuka"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sub-summary"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                {lang === 'id' ? 'Ringkasan Katalog *' : 'Catalog Summary *'}
              </label>
              <textarea
                id="sub-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ringkasan singkat minimal 15 karakter untuk indeks katalog & crawler AI..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
              />
              {fieldErrors.summary && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.summary}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="sub-content"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                {lang === 'id'
                  ? 'Isi Naskah / Abstrak / Catatan Panel (Pisahkan paragraf dengan baris kosong) *'
                  : 'Manuscript / Abstract / Panel Script (Separate paragraphs with blank lines) *'}
              </label>
              <textarea
                id="sub-content"
                rows={6}
                value={contentBody}
                onChange={(e) => setContentBody(e.target.value)}
                placeholder="Tulis bab pembuka, abstrak ilmiah, atau adegan panel..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
              />
              {fieldErrors.contentBody && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {fieldErrors.contentBody}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                disabled={submitStatus === 'submitting'}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {submitStatus === 'submitting'
                    ? lang === 'id'
                      ? 'Menerbitkan...'
                      : 'Publishing...'
                    : lang === 'id'
                      ? 'Terbitkan ke VZ Library'
                      : 'Publish to VZ Library'}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Tab 2: VZ Desk `.vz*` Package Uploader + Markdown & YAML Importer */}
      {activeTab === 'vzdesk' && (
        <div className="mt-8 space-y-6">
          {deskError && (
            <div
              role="alert"
              data-testid="vzdesk-error-alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{deskError}</span>
            </div>
          )}

          {/* Panel A: Native `.vz*` Package & `.md` File Uploader */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <FileArchive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>VZ Desk Open Package v2 · SHA-256 Verified · Max 2 MB</span>
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Unggah Berkas Paket .vz* atau .md dari VZ Desk'
                    : 'Upload .vz* Package or .md File from VZ Desk'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Mendukung paket berekstensi .vzdoc, .vzpress, .vzdiary, .vzcite, .vzsheet, .vzslide, .vzdraw, .vzmath, .vzekon, .vzdesk (cloud shortcut), .vzdoc.json, .vzcite.json, seluruh ekstensi .vz*, serta berkas .md.'
                    : 'Supports .vzdoc, .vzpress, .vzdiary, .vzcite, .vzsheet, .vzslide, .vzdraw, .vzmath, .vzekon, .vzdesk cloud shortcuts, legacy .vzdoc.json/.vzcite.json, any .vz* package, and .md files.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleVzDoc}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200 dark:hover:bg-[#191E28] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Unduh Contoh .vzdoc' : 'Download Sample .vzdoc'}</span>
              </button>
            </div>

            {/* Drag-and-Drop File Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDropFile}
              className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                isDraggingFile
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 dark:border-[#2B3242] dark:bg-[#0E1117]'
              }`}
            >
              <Upload className="h-6 w-6 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                {isParsingFile
                  ? lang === 'id'
                    ? 'Membongkar dan memverifikasi integritas berkas...'
                    : 'Unpacking and verifying file integrity...'
                  : lang === 'id'
                    ? 'Seret & lepas berkas .vz* atau .md di sini'
                    : 'Drag & drop a .vz* or .md file here'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                .vzdoc · .vzpress · .vzdiary · .vzcite · .vzsheet · .vzdraw · .vzdesk · .vz* · .md
              </p>

              <input
                ref={fileInputRef}
                id="vz-file-upload-input"
                data-testid="vz-file-upload-input"
                type="file"
                accept={VZ_FILE_INPUT_ACCEPT}
                onChange={handleFileInputChange}
                className="sr-only"
              />
              <label
                htmlFor="vz-file-upload-input"
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Pilih Berkas .vz* / .md' : 'Choose .vz* / .md File'}</span>
              </label>
            </div>

            {/* Parsed `.vz*` Metadata Preview Card */}
            {parsedVzFile && (
              <div
                data-testid="vz-parsed-preview"
                className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#262C3B] dark:bg-[#0E1117]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-[#1E2430]">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {parsedVzFile.fileName} · {parsedVzFile.detectedApp} · {parsedVzFile.formats.join(' / ')}
                    </p>
                    <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900 dark:text-white">
                      {parsedVzFile.title}
                    </h3>
                  </div>

                  {parsedVzFile.checksumVerified && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      <span>SHA-256 Terverifikasi</span>
                    </span>
                  )}
                </div>

                <dl className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Penulis / Pemilik' : 'Author / Owner'}
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                      {parsedVzFile.author || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Sub-Aplikasi Tujuan' : 'Target Sub-App'}
                    </dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                      VZ {parsedVzFile.category[0].toUpperCase() + parsedVzFile.category.slice(1)} ({parsedVzFile.category}.vz.gay)
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Panjang Naskah' : 'Body Length'}
                    </dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {parsedVzFile.body.length.toLocaleString('id-ID')} {lang === 'id' ? 'karakter' : 'chars'}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {parsedVzFile.summary}
                </p>

                {parsedVzFile.warnings.length > 0 && (
                  <ul className="mt-3 space-y-1 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    {parsedVzFile.warnings.map((w, idx) => (
                      <li key={idx}>• {w}</li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    data-testid="vz-load-to-form-btn"
                    onClick={handleLoadParsedVzToForm}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#1C222E]"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lang === 'id' ? 'Tinjau di Formulir' : 'Review in Form'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="vz-direct-publish-btn"
                    disabled={isDirectPublishing}
                    onClick={handleDirectPublishVzFile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isDirectPublishing
                        ? lang === 'id'
                          ? 'Menerbitkan...'
                          : 'Publishing...'
                        : lang === 'id'
                          ? 'Terbitkan Langsung via API'
                          : 'Publish Directly via API'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Panel B: Existing Markdown + YAML Frontmatter Importer (Preserved & Improved) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Impor Naskah Markdown + YAML dari VZ Desk'
                    : 'Import Markdown + YAML from VZ Desk'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Tempel ekspor berkas .md dari VZ Docs, VZ Diary, atau VZ Press (desk.vz.gay). Sistem otomatis mengekstrak metadata frontmatter (termasuk daftar YAML multi-baris, array sebaris, dan alias kategori) untuk diterbitkan ke VZ Library.'
                    : 'Paste exported .md content from VZ Docs, VZ Diary, or VZ Press (desk.vz.gay). Frontmatter metadata (including multi-line YAML lists, inline arrays, and category aliases) is automatically extracted.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeskMarkdown(SAMPLE_VZDESK_MARKDOWN);
                  setDeskError('');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Muat Contoh' : 'Load Sample'}</span>
              </button>
            </div>

            <label
              htmlFor="vzdesk-md-input"
              className="mt-4 block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Markdown + YAML Frontmatter
            </label>
            <textarea
              id="vzdesk-md-input"
              rows={11}
              value={deskMarkdown}
              onChange={(e) => {
                setDeskMarkdown(e.target.value);
                if (deskError) setDeskError('');
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200"
            />

            {/* Live Frontmatter Extraction Bar */}
            {liveMarkdownPreview && (
              <div
                data-testid="md-live-preview"
                className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 font-mono text-[11px] text-slate-600 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-300"
              >
                <span>
                  <strong className="text-slate-900 dark:text-white">Judul:</strong>{' '}
                  {liveMarkdownPreview.title || '—'}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Penulis:</strong>{' '}
                  {liveMarkdownPreview.author || '—'}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Tujuan:</strong>{' '}
                  {liveMarkdownPreview.category}
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-white">Subjek:</strong>{' '}
                  {liveMarkdownPreview.subjects.length > 0
                    ? liveMarkdownPreview.subjects.join(', ')
                    : '—'}
                </span>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                API Endpoint: POST /api/compat/vzdesk (Multipart .vz* / Binary / Markdown / JSON)
              </p>
              <button
                type="button"
                data-testid="parse-md-btn"
                onClick={handleImportFromDeskMarkdown}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
              >
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'id' ? 'Urai ke Formulir Publikasi' : 'Parse Into Publish Form'}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: VZ Builder & Go-Blog Embed Widget Generator */}
      {activeTab === 'vzbuilder' && (
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Generator Widget Sematan VZ Builder & Go-Blog' : 'VZ Builder & Go-Blog Embed Generator'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Sematkan kartu karya, tautan pembaca, atau blok sitasi BibTeX aman langsung ke situs *.orgz.top, *.kopi.pw, *.kaca.blog, dan *.jajanan.online.'
              : 'Embed safe catalog cards, reader links, or BibTeX citation blocks directly into *.orgz.top, *.kopi.pw, *.kaca.blog, and *.jajanan.online sites.'}
          </p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="embed-item" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'id' ? 'Pilih Karya' : 'Select Work'}
              </label>
              <select
                id="embed-item"
                value={selectedEmbedItem?.id ?? ''}
                onChange={(e) => setEmbedItemId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.accessionNumber} — {it.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="embed-mode" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'id' ? 'Mode Widget' : 'Widget Mode'}
              </label>
              <select
                id="embed-mode"
                value={embedMode}
                onChange={(e) => setEmbedMode(e.target.value as 'card' | 'reader' | 'citation')}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
              >
                <option value="card">Kartu Katalog (Card)</option>
                <option value="reader">Tautan Pembaca (Reader)</option>
                <option value="citation">Blok Sitasi BibTeX (Citation)</option>
              </select>
            </div>

            <div>
              <label htmlFor="embed-theme" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'id' ? 'Tema Sematan' : 'Embed Theme'}
              </label>
              <select
                id="embed-theme"
                value={embedTheme}
                onChange={(e) => setEmbedTheme(e.target.value as 'light' | 'dark' | 'auto')}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#232732] dark:bg-[#0E1117] dark:text-white"
              >
                <option value="auto">Otomatis (Auto)</option>
                <option value="light">Terang (Light)</option>
                <option value="dark">Gelap (Dark)</option>
              </select>
            </div>
          </div>

          <pre
            data-testid="vzbuilder-embed-code"
            className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200 whitespace-pre-wrap"
          >
            {embedSnippet}
          </pre>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Feed API: GET /api/compat/vzbuilder?slug={selectedEmbedItem?.slug ?? ''}
            </p>
            <button
              type="button"
              onClick={handleCopyEmbed}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
            >
              {copiedEmbed ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedEmbed ? (lang === 'id' ? 'Kode Tersalin' : 'Snippet Copied') : (lang === 'id' ? 'Salin Kode Sematan' : 'Copy Embed Code')}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
