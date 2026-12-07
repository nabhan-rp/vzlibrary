import { NextRequest, NextResponse } from 'next/server';
import { parseVzDeskMarkdown, validateAndBuildSubmission } from '@/lib/libraryEngine';
import { addSubmittedItem } from '@/lib/submissionStore';
import {
  MAX_VZ_UPLOAD_BYTES,
  parseVzUploadFile,
  VZ_NATIVE_EXTENSIONS,
} from '@/lib/vzPackageParser';
import type { SubmissionInput } from '@/lib/types';

export const runtime = 'edge';

const ALLOWED_DESK_ORIGINS = new Set([
  'https://desk.vz.gay',
  'https://docs.vz.gay',
  'https://diary.vz.gay',
  'https://press.vz.gay',
  'https://cite.vz.gay',
  'https://sheets.vz.gay',
  'https://library.vz.gay',
]);

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function buildCorsHeaders(origin: string | null): Record<string, string> {
  if (origin && ALLOWED_DESK_ORIGINS.has(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-VZ-Ecosystem-Key, X-VZ-Filename',
      Vary: 'Origin',
    };
  }
  return { Vary: 'Origin' };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(req.headers.get('origin')),
  });
}

export async function GET(req: NextRequest) {
  return NextResponse.json(
    {
      ok: true,
      integration: 'vzdesk-to-vzlibrary',
      version: '2.0',
      acceptedFormats: [
        'multipart/form-data (.vz* packages & .md files)',
        'application/vnd.vzdesk.*+zip (.vzdoc, .vzpress, .vzdiary, .vzcite, .vzsheet, etc.)',
        'text/markdown (YAML frontmatter)',
        'application/json (.vzdesk shortcut / .vzdoc.json / direct metadata)',
      ],
      supportedExtensions: [...VZ_NATIVE_EXTENSIONS, '.md', '.markdown'],
      maxUploadBytes: MAX_VZ_UPLOAD_BYTES,
      targetSubApps: ['books', 'comic', 'manga', 'science'],
      citationSupport: ['apa', 'ieee', 'mla', 'chicago', 'bibtex', 'ris'],
      endpoints: {
        publish: 'POST /api/compat/vzdesk',
        uiHandoff: 'https://library.vz.gay/submit?tab=vzdesk&source=vzdesk',
      },
    },
    { headers: buildCorsHeaders(req.headers.get('origin')) },
  );
}

export async function POST(req: NextRequest) {
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  const expectedKey = process.env.VZ_ECOSYSTEM_API_KEY;
  if (expectedKey) {
    const provided = req.headers.get('x-vz-ecosystem-key') || '';
    if (!constantTimeEqual(provided, expectedKey)) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized VZ Desk ecosystem key.' },
        { status: 401, headers: corsHeaders },
      );
    }
  }

  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  let input: Partial<SubmissionInput>;
  let parsedMeta: {
    kind?: string;
    detectedApp?: string;
    checksumVerified?: boolean | null;
    warnings?: string[];
  } = {};

  try {
    // Mode 1: Multipart upload of `.vz*` package or `.md` file
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const uploaded = formData.get('file');
      if (!uploaded || typeof uploaded === 'string') {
        return NextResponse.json(
          { ok: false, error: 'Field berkas "file" (.vz* atau .md) wajib disertakan.' },
          { status: 400, headers: corsHeaders },
        );
      }

      if (uploaded.size > MAX_VZ_UPLOAD_BYTES) {
        return NextResponse.json(
          { ok: false, error: 'Ukuran berkas melebihi batas maksimal 2 MB.' },
          { status: 413, headers: corsHeaders },
        );
      }

      const bytes = new Uint8Array(await uploaded.arrayBuffer());
      const parsed = await parseVzUploadFile(bytes, uploaded.name);
      parsedMeta = {
        kind: parsed.kind,
        detectedApp: parsed.detectedApp,
        checksumVerified: parsed.checksumVerified,
        warnings: parsed.warnings,
      };
      input = {
        title: parsed.title,
        subtitle: parsed.subtitle,
        author: parsed.author,
        category: parsed.category,
        summary: parsed.summary,
        contentBody: parsed.body,
        subjects: parsed.subjects,
        formats: parsed.formats,
        isbnOrDoi: parsed.isbnOrDoi,
        sourceEcosystem: parsed.sourceEcosystem,
        sourceUrl: parsed.sourceUrl,
      };
    } else if (
      contentType.includes('application/vnd.vzdesk') ||
      contentType.includes('application/zip') ||
      contentType.includes('application/octet-stream')
    ) {
      // Mode 2: Raw binary `.vz*` package upload
      const rawBuf = await req.arrayBuffer();
      if (rawBuf.byteLength > MAX_VZ_UPLOAD_BYTES) {
        return NextResponse.json(
          { ok: false, error: 'Ukuran paket .vz* melebihi batas maksimal 2 MB.' },
          { status: 413, headers: corsHeaders },
        );
      }
      const fileName = req.headers.get('x-vz-filename') || 'paket-vzdesk.vzdoc';
      const parsed = await parseVzUploadFile(new Uint8Array(rawBuf), fileName);
      parsedMeta = {
        kind: parsed.kind,
        detectedApp: parsed.detectedApp,
        checksumVerified: parsed.checksumVerified,
        warnings: parsed.warnings,
      };
      input = {
        title: parsed.title,
        subtitle: parsed.subtitle,
        author: parsed.author,
        category: parsed.category,
        summary: parsed.summary,
        contentBody: parsed.body,
        subjects: parsed.subjects,
        formats: parsed.formats,
        isbnOrDoi: parsed.isbnOrDoi,
        sourceEcosystem: parsed.sourceEcosystem,
        sourceUrl: parsed.sourceUrl,
      };
    } else {
      // Mode 3: Text Markdown + YAML or JSON payload (including `.vzdesk` shortcut JSON)
      const rawBody = await req.text();
      if (rawBody.length > 256_000) {
        return NextResponse.json(
          { ok: false, error: 'Payload naskah VZ Desk melebihi batas 256 KB.' },
          { status: 413, headers: corsHeaders },
        );
      }

      if (contentType.includes('text/markdown') || contentType.includes('text/plain')) {
        const parsed = parseVzDeskMarkdown(rawBody);
        input = {
          title: parsed.title,
          subtitle: parsed.subtitle,
          author: parsed.author,
          category: parsed.category,
          summary: parsed.summary,
          contentBody: parsed.body,
          subjects: parsed.subjects,
          isbnOrDoi: parsed.isbnOrDoi,
          sourceEcosystem: 'vzdesk',
        };
      } else {
        const json = JSON.parse(rawBody) as Partial<SubmissionInput> & {
          markdown?: string;
          schema?: string;
        };
        if (json.schema === 'vz-desk-shortcut-v1') {
          const parsed = await parseVzUploadFile(
            new TextEncoder().encode(rawBody),
            'shortcut.vzdesk',
          );
          input = {
            title: parsed.title,
            subtitle: parsed.subtitle,
            author: parsed.author,
            category: parsed.category,
            summary: parsed.summary,
            contentBody: parsed.body,
            subjects: parsed.subjects,
            formats: parsed.formats,
            sourceEcosystem: 'vzdesk',
            sourceUrl: parsed.sourceUrl,
          };
        } else if (typeof json.markdown === 'string' && json.markdown.trim()) {
          const parsed = parseVzDeskMarkdown(json.markdown);
          input = {
            title: json.title || parsed.title,
            subtitle: json.subtitle || parsed.subtitle,
            author: json.author || parsed.author,
            category: json.category || parsed.category,
            summary: json.summary || parsed.summary,
            contentBody: json.contentBody || parsed.body,
            subjects: json.subjects?.length ? json.subjects : parsed.subjects,
            isbnOrDoi: json.isbnOrDoi || parsed.isbnOrDoi,
            sourceEcosystem: 'vzdesk',
          };
        } else {
          input = { ...json, sourceEcosystem: 'vzdesk' };
        }
      }
    }
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Payload berkas .vz* atau Markdown VZ Desk tidak valid.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: 400, headers: corsHeaders },
    );
  }

  const validation = validateAndBuildSubmission(input);
  if (!validation.ok || !validation.data) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Validasi naskah VZ Desk gagal.',
        errors: validation.errors,
      },
      { status: 400, headers: corsHeaders },
    );
  }

  const saved = addSubmittedItem(validation.data);
  return NextResponse.json(
    {
      ok: true,
      publishedUrl: `https://${saved.category}.vz.gay/${saved.slug}`,
      importMeta: parsedMeta,
      item: saved,
    },
    { status: 201, headers: corsHeaders },
  );
}
