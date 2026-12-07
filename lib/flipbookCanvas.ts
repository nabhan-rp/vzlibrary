import {
  FLIPBOOK_BINDING_THEMES,
  type FlipbookBindingTheme,
  type FlipbookPage,
} from './flipbookPages';
import type { LibraryItem } from './types';

export const FLIPBOOK_CANVAS_W = 768;
export const FLIPBOOK_CANVAS_H = 1024;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 18,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderFlipbookPageToCanvas(
  canvas: HTMLCanvasElement,
  page: FlipbookPage | null,
  item: LibraryItem,
  bindingKey: FlipbookBindingTheme,
  side: 'left' | 'right',
  loadedImages: Map<string, HTMLImageElement>,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (canvas.width !== FLIPBOOK_CANVAS_W || canvas.height !== FLIPBOOK_CANVAS_H) {
    canvas.width = FLIPBOOK_CANVAS_W;
    canvas.height = FLIPBOOK_CANVAS_H;
  }

  const W = FLIPBOOK_CANVAS_W;
  const H = FLIPBOOK_CANVAS_H;
  const theme = FLIPBOOK_BINDING_THEMES[bindingKey];
  const isDarkInkPanel = page?.kind === 'panel' && (page.tone === 'ink' || page.tone === 'dusk');

  // 1. Paper Base Fill (slightly warmer cream so directional key light never washes out ink)
  ctx.fillStyle = isDarkInkPanel
    ? page.tone === 'dusk'
      ? '#1A202C'
      : '#13161D'
    : '#EFE9DC';
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle Warm Archival Fiber Texture
  ctx.save();
  ctx.globalAlpha = isDarkInkPanel ? 0.04 : 0.04;
  ctx.fillStyle = isDarkInkPanel ? '#FFFFFF' : '#6B5842';
  for (let y = 16; y < H; y += 22) {
    ctx.fillRect(0, y, W, 1);
  }
  ctx.restore();

  // 3. Spine Gutter Shadow Gradient (gives authentic book fold depth)
  const gutterW = 72;
  const gutterGrad =
    side === 'left'
      ? ctx.createLinearGradient(W - gutterW, 0, W, 0)
      : ctx.createLinearGradient(0, 0, gutterW, 0);
  if (side === 'left') {
    gutterGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
    gutterGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.10)');
    gutterGrad.addColorStop(1, 'rgba(15, 23, 42, 0.28)');
    ctx.fillStyle = gutterGrad;
    ctx.fillRect(W - gutterW, 0, gutterW, H);
  } else {
    gutterGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
    gutterGrad.addColorStop(0.35, 'rgba(15, 23, 42, 0.10)');
    gutterGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = gutterGrad;
    ctx.fillRect(0, 0, gutterW, H);
  }

  // Empty endpaper guard
  if (!page) {
    ctx.strokeStyle = 'rgba(120, 113, 108, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.fillStyle = '#334155';
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('VZ LIBRARY · ARCHIVAL ENDPAPER', W / 2, H / 2);
    return;
  }

  const padX = 64;
  const contentW = W - padX * 2;
  const ink = isDarkInkPanel ? '#F8FAFC' : '#0B0F17';
  const muted = isDarkInkPanel ? '#CBD5E1' : '#334155';

  // 4. Cover Page Layout
  if (page.kind === 'cover') {
    ctx.fillStyle = item.coverPalette.bg || theme.coverHex;
    ctx.fillRect(0, 0, W, H);

    const coverImg = page.imageUrl ? loadedImages.get(page.imageUrl) : undefined;
    if (coverImg && coverImg.complete && coverImg.naturalWidth > 0) {
      // Draw cover art filling top 68% cleanly
      const artH = Math.round(H * 0.66);
      const imgRatio = coverImg.naturalWidth / coverImg.naturalHeight;
      const boxRatio = W / artH;
      let sx = 0;
      let sy = 0;
      let sw = coverImg.naturalWidth;
      let sh = coverImg.naturalHeight;
      if (imgRatio > boxRatio) {
        sw = coverImg.naturalHeight * boxRatio;
        sx = (coverImg.naturalWidth - sw) / 2;
      } else {
        sh = coverImg.naturalWidth / boxRatio;
        sy = (coverImg.naturalHeight - sh) / 2;
      }
      ctx.drawImage(coverImg, sx, sy, sw, sh, 0, 0, W, artH);

      // Clean dark scrim band at bottom for high-contrast typographic legibility
      const scrim = ctx.createLinearGradient(0, artH - 130, 0, artH);
      scrim.addColorStop(0, 'rgba(11, 13, 17, 0)');
      scrim.addColorStop(1, item.coverPalette.bg || theme.coverHex);
      ctx.fillStyle = scrim;
      ctx.fillRect(0, artH - 130, W, 130);
    } else {
      // Pure editorial folio geometry
      ctx.strokeStyle = theme.brassHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(42, 42, W - 84, H - 84);
      ctx.lineWidth = 1;
      ctx.strokeRect(54, 54, W - 108, H - 108);
    }

    // Gold/accent brass rule
    ctx.fillStyle = theme.brassHex;
    ctx.fillRect(padX, H - 318, 96, 4);

    // Accession Header
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(page.footerLabel.toUpperCase(), padX, H - 282);

    // Cover Title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px Georgia, "Times New Roman", serif';
    const titleLines = wrapLines(ctx, page.heading, contentW, 3);
    let ty = H - 226;
    for (const line of titleLines) {
      ctx.fillText(line, padX, ty);
      ty += 52;
    }

    // Author & Format
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '500 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(page.bodyLines[0] ?? item.author, padX, Math.min(H - 86, ty + 16));

    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(page.bodyLines[2] ?? item.formats.join(' · '), padX, H - 48);
    return;
  }

  // 5. Running Header & Archival Frame for Interior Pages
  ctx.strokeStyle = isDarkInkPanel ? 'rgba(255,255,255,0.14)' : 'rgba(28,25,23,0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(38, 38, W - 76, H - 76);

  ctx.fillStyle = muted;
  ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(page.footerLabel.slice(0, 44).toUpperCase(), padX, 78);
  ctx.textAlign = 'right';
  ctx.fillText(page.pageNumberLabel, W - padX, 78);

  ctx.beginPath();
  ctx.moveTo(padX, 94);
  ctx.lineTo(W - padX, 94);
  ctx.stroke();

  let cursorY = 144;
  ctx.textAlign = 'left';

  if (page.subheading) {
    ctx.fillStyle = isDarkInkPanel ? '#F59E0B' : theme.accentHex;
    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(page.subheading.slice(0, 52), padX, cursorY);
    cursorY += 34;
  }

  // Page Heading
  ctx.fillStyle = ink;
  ctx.font = '700 32px Georgia, "Times New Roman", serif';
  const headLines = wrapLines(ctx, page.heading, contentW, 3);
  for (const hl of headLines) {
    ctx.fillText(hl, padX, cursorY);
    cursorY += 40;
  }
  cursorY += 12;

  // 6. Comic / Manga Panel Page
  if (page.kind === 'panel') {
    const img = page.imageUrl ? loadedImages.get(page.imageUrl) : undefined;
    const panelBoxH = img ? 430 : 250;

    ctx.save();
    drawRoundedRect(ctx, padX, cursorY, contentW, panelBoxH, 12);
    ctx.fillStyle = isDarkInkPanel ? '#0A0C10' : '#ECE6DA';
    ctx.fill();
    ctx.strokeStyle = isDarkInkPanel ? 'rgba(255,255,255,0.28)' : 'rgba(28,25,23,0.28)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.clip();
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const boxRatio = contentW / panelBoxH;
      let dw = contentW;
      let dh = panelBoxH;
      let dx = padX;
      let dy = cursorY;
      if (imgRatio > boxRatio) {
        dh = contentW / imgRatio;
        dy = cursorY + (panelBoxH - dh) / 2;
      } else {
        dw = panelBoxH * imgRatio;
        dx = padX + (contentW - dw) / 2;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
    } else {
      // Structured illustrated storyboard frame when no raster image is attached
      ctx.fillStyle = isDarkInkPanel ? '#1F2937' : '#D6CFC0';
      ctx.fillRect(padX + 20, cursorY + 20, contentW - 40, panelBoxH - 40);
      ctx.fillStyle = muted;
      ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        item.category === 'manga' ? 'MONOCHROME STORYBOARD PLATE' : 'GRAPHIC PANEL FRAME',
        padX + 38,
        cursorY + 58,
      );
      ctx.fillStyle = ink;
      ctx.font = '400 21px Georgia, serif';
      const noteLines = wrapLines(ctx, page.bodyLines[0] ?? '', contentW - 76, 5);
      let ny = cursorY + 102;
      for (const nl of noteLines) {
        ctx.fillText(nl, padX + 38, ny);
        ny += 30;
      }
    }
    ctx.restore();

    cursorY += panelBoxH + 28;

    // Scene note caption
    if (img && page.bodyLines[0]) {
      ctx.fillStyle = muted;
      ctx.font = 'italic 19px Georgia, serif';
      const capLines = wrapLines(ctx, page.bodyLines[0], contentW, 3);
      for (const cl of capLines) {
        ctx.fillText(cl, padX, cursorY);
        cursorY += 27;
      }
      cursorY += 12;
    }

    // Speech / Dialogue Callouts
    if (page.dialogue && page.dialogue.length > 0) {
      for (const line of page.dialogue.slice(0, 3)) {
        if (cursorY > H - 120) break;
        ctx.font = '500 20px system-ui, -apple-system, sans-serif';
        const dLines = wrapLines(ctx, line, contentW - 36, 3);
        const boxH = dLines.length * 28 + 26;
        drawRoundedRect(ctx, padX, cursorY, contentW, boxH, 10);
        ctx.fillStyle = isDarkInkPanel ? 'rgba(255,255,255,0.08)' : '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = isDarkInkPanel ? 'rgba(255,255,255,0.22)' : 'rgba(28,25,23,0.18)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = ink;
        let dy = cursorY + 30;
        for (const dl of dLines) {
          ctx.fillText(dl, padX + 18, dy);
          dy += 28;
        }
        cursorY += boxH + 14;
      }
    }
  } else if (page.kind === 'dataset' && page.tableHeaders && page.tableRows) {
    // 7. Scientific Dataset Table Sheet
    ctx.fillStyle = muted;
    ctx.font = '400 20px Georgia, serif';
    for (const para of page.bodyLines) {
      const pLines = wrapLines(ctx, para, contentW, 4);
      for (const pl of pLines) {
        ctx.fillText(pl, padX, cursorY);
        cursorY += 28;
      }
    }
    cursorY += 22;

    const cols = page.tableHeaders.length;
    const colW = contentW / Math.max(1, cols);

    // Table Header
    ctx.fillStyle = theme.coverHex;
    ctx.fillRect(padX, cursorY, contentW, 46);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    page.tableHeaders.forEach((hdr, i) => {
      ctx.fillText(hdr.slice(0, 14), padX + i * colW + 10, cursorY + 29);
    });
    cursorY += 46;

    // Table Rows
    page.tableRows.forEach((row, rIdx) => {
      ctx.fillStyle = rIdx % 2 === 0 ? 'rgba(28,25,23,0.04)' : 'rgba(28,25,23,0.01)';
      ctx.fillRect(padX, cursorY, contentW, 44);
      ctx.fillStyle = ink;
      ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      row.forEach((cell, cIdx) => {
        ctx.fillText(cell.slice(0, 15), padX + cIdx * colW + 10, cursorY + 27);
      });
      cursorY += 44;
    });
  } else {
    // 8. Editorial Chapter / Colophon / Back-Cover Typography
    ctx.fillStyle = ink;
    const isMonospaceCitation = page.kind === 'back-cover';
    ctx.font = isMonospaceCitation
      ? '400 20px ui-monospace, SFMono-Regular, Menlo, monospace'
      : '400 23px Georgia, "Times New Roman", serif';
    const lineHeight = isMonospaceCitation ? 32 : 36;

    for (const para of page.bodyLines) {
      if (cursorY > H - 120) break;
      const lines = wrapLines(ctx, para, contentW, 14);
      for (const ln of lines) {
        if (cursorY > H - 110) break;
        ctx.fillText(ln, padX, cursorY);
        cursorY += lineHeight;
      }
      cursorY += 20;
    }

    if (page.kind === 'back-cover') {
      ctx.fillStyle = theme.brassHex;
      ctx.fillRect(padX, H - 154, 120, 3);
      ctx.fillStyle = muted;
      ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('INKFRAME 3D STUDIO · VZ LIBRARY', padX, H - 122);
    }
  }

  // 9. Bottom Folio Footer
  ctx.fillStyle = muted;
  ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${page.accessionNumber}  ·  ${page.pageNumberLabel}`, W / 2, H - 56);
}
