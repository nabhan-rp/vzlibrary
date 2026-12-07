export type Lang = 'id' | 'en';

export type LibrarySubApp = 'hub' | 'books' | 'comic' | 'manga' | 'science';

export type PortalHost =
  | 'library.vz.gay'
  | 'books.vz.gay'
  | 'comic.vz.gay'
  | 'manga.vz.gay'
  | 'science.vz.gay'
  | 'knowledge.vz.gay';

export type CatalogCategory = 'books' | 'comic' | 'manga' | 'science';

export type CitationStyle = 'apa' | 'ieee' | 'mla' | 'chicago' | 'bibtex' | 'ris';

export type SourceEcosystem = 'direct' | 'vzdesk' | 'vzbuilder' | 'vzgreen' | 'vzfithealth';

export interface BilingualText {
  id: string;
  en: string;
}

export interface BookChapter {
  id: string;
  number: number;
  title: string;
  readMinutes: number;
  paragraphs: string[];
}

export interface VisualPanel {
  pageNumber: number;
  caption: string;
  sceneNotes: string;
  dialogue: string[];
  tone: 'daylight' | 'dusk' | 'ink' | 'parchment';
  imageUrl?: string;
}

export interface DatasetColumn {
  key: string;
  label: string;
  unit?: string;
  numeric?: boolean;
}

export interface DatasetTable {
  filename: string;
  license: string;
  updatedAt: string;
  columns: DatasetColumn[];
  rows: Array<Record<string, string | number>>;
}

export interface WritingClassModule {
  id: string;
  order: number;
  title: BilingualText;
  duration: string;
  level: BilingualText;
  summary: BilingualText;
  deliverable: BilingualText;
  vzDeskTemplate: string;
}

export interface LibraryItem {
  id: string;
  slug: string;
  category: CatalogCategory;
  title: string;
  subtitle: string;
  author: string;
  publisher: string;
  year: number;
  language: 'id' | 'en' | 'id/en' | 'ja/id';
  formats: string[];
  subjects: string[];
  summary: BilingualText;
  readTimeLabel: string;
  pageCount: number;
  coverImage?: string;
  coverPalette: {
    bg: string;
    accent: string;
    ink: string;
  };
  isbnOrDoi?: string;
  accessionNumber: string;
  sourceEcosystem: SourceEcosystem;
  featured?: boolean;
  readingDirection?: 'ltr' | 'rtl';
  chapters?: BookChapter[];
  panels?: VisualPanel[];
  dataset?: DatasetTable;
  createdAt: string;
}

export interface SubmissionInput {
  title: string;
  subtitle?: string;
  author: string;
  category: CatalogCategory;
  summary: string;
  contentBody: string;
  formats?: string[];
  subjects?: string[];
  language?: LibraryItem['language'];
  isbnOrDoi?: string;
  sourceEcosystem?: SourceEcosystem;
  sourceUrl?: string;
}

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  errors: Record<string, string>;
}

export interface VzBuilderEmbedOptions {
  item: LibraryItem;
  mode: 'card' | 'reader' | 'citation';
  theme: 'light' | 'dark' | 'auto';
  origin?: string;
}
