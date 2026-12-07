import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_LIBRARY_ITEMS } from './catalogData';
import {
  buildFlipbookPages,
  calculateReadingXp,
  computePageCurlVertex,
  getDefaultBindingForItem,
  getSpreadPair,
} from './flipbookPages';

test('buildFlipbookPages generates balanced even-page spreads for all catalog categories', () => {
  for (const item of SEED_LIBRARY_ITEMS) {
    const pages = buildFlipbookPages(item, 'id');
    assert.ok(pages.length >= 4, `${item.id} should have at least 4 pages`);
    assert.equal(pages.length % 2, 0, `${item.id} should have an even number of pages`);
    assert.equal(pages[0].kind, 'cover');
    assert.equal(pages[pages.length - 1].kind, 'back-cover');
  }
});

test('buildFlipbookPages includes open dataset appendix for science items with dataset', () => {
  const scienceWithDataset = SEED_LIBRARY_ITEMS.find(
    (item) => item.category === 'science' && Boolean(item.dataset),
  );
  assert.ok(scienceWithDataset, 'expected seeded science item with dataset');

  const pages = buildFlipbookPages(scienceWithDataset, 'id');
  const datasetPage = pages.find((p) => p.kind === 'dataset');
  assert.ok(datasetPage, 'expected dataset appendix page in 3D flipbook');
  assert.ok((datasetPage.tableHeaders?.length ?? 0) >= 2);
  assert.ok((datasetPage.tableRows?.length ?? 0) >= 2);
});

test('getSpreadPair respects LTR vs authentic RTL (Manga) spread placement and clamping', () => {
  const manga = SEED_LIBRARY_ITEMS.find((item) => item.category === 'manga');
  assert.ok(manga, 'expected seeded manga item');
  const pages = buildFlipbookPages(manga, 'id');

  const ltrPair = getSpreadPair(pages, 0, false);
  assert.equal(ltrPair.leftPage?.index, 0);
  assert.equal(ltrPair.rightPage?.index, 1);

  const rtlPair = getSpreadPair(pages, 0, true);
  assert.equal(rtlPair.rightPage?.index, 0, 'in RTL spread, earlier page sits on right');
  assert.equal(rtlPair.leftPage?.index, 1, 'in RTL spread, next page sits on left');

  const clampedHigh = getSpreadPair(pages, 999, true);
  assert.equal(clampedHigh.spreadIndex, clampedHigh.totalSpreads - 1);
  const clampedLow = getSpreadPair(pages, -5, false);
  assert.equal(clampedLow.spreadIndex, 0);
});

test('computePageCurlVertex keeps spine anchored and lifts fore-edge smoothly at mid-flip', () => {
  const spineStart = computePageCurlVertex(0, 0, 2.12, 2.84, 0.5, 1, 'curl-classic');
  assert.equal(spineStart.x, 0);
  assert.equal(spineStart.y, 0);

  const foreEdgeMid = computePageCurlVertex(1, 0, 2.12, 2.84, 0.5, 1, 'curl-classic');
  assert.ok(foreEdgeMid.y > 1.5, 'fore-edge should arch upward at mid-flip');

  const foreEdgeEnd = computePageCurlVertex(1, 0, 2.12, 2.84, 1, 1, 'curl-classic');
  assert.ok(foreEdgeEnd.x < -2.0, 'fore-edge should land on left page when direction=1 finishes');
  assert.ok(Math.abs(foreEdgeEnd.y) < 0.01, 'fore-edge should settle flat at progress=1');
});

test('calculateReadingXp deduplicates spreads and awards completion bonus', () => {
  const partial = calculateReadingXp([0, 0, 1], 4);
  assert.equal(partial.xp, 30);
  assert.equal(partial.progressPct, 50);
  assert.equal(partial.completed, false);

  const complete = calculateReadingXp([0, 1, 2, 3], 4);
  assert.equal(complete.xp, 4 * 15 + 40);
  assert.equal(complete.progressPct, 100);
  assert.equal(complete.completed, true);
});

test('getDefaultBindingForItem assigns distinct binding themes per sub-app', () => {
  const bindings = new Set(SEED_LIBRARY_ITEMS.map((item) => getDefaultBindingForItem(item)));
  assert.ok(bindings.size >= 4);
});
