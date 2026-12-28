import { printFile } from '@/apps/shared/utils/printFile';
import { toBlob } from '@/apps/shared/utils/toBlob';

import { loadImages } from '../components/Grid/helpers/drawObjects';
import { type Rect } from '../components/Grid/helpers/view';
import { readTheme } from '../file/helpers/readTheme';
import { escapeXml } from '../file/helpers/xml';
import { getGeometry } from '../store/geometry';
import { type Range, type Sheet, type Workbook } from '../types/Workbook';
import { createHeaderFooter, HEADER_CSS } from './helpers/createHeaderFooter';
import { createLayout, type PrintLayout } from './helpers/createLayout';
import { DEFAULT_SETTINGS } from './helpers/defaultSettings';
import { drawPage } from './helpers/drawPage';
import { getPaper } from './helpers/getPaper';
import { getPrintArea } from './helpers/getPrintArea';

export type PrintOptions = {
  /** When a page starts, from 1. */
  onProgress: (page: number, pageCount: number) => void;
  /** Instead of the whole sheet. */
  ranges?: readonly Range[];
  signal: AbortSignal;
};

/** Pages whose pictures are encoded at the same time. */
const ENCODED_MAX = 3;
const PAGES_MAX = 1000;
/** Of the pictures, in bytes: the browser takes about five times as much to print them. */
const SIZE_MAX = 300_000_000;

/** Prints a sheet or some of its cells: a picture of the cells of each page, and the texts around them. */
export async function printSheet(
  workbook: Workbook,
  sheet: Sheet,
  title: string,
  { onProgress, ranges: selectedRanges, signal }: PrintOptions,
): Promise<void> {
  const settings = sheet.print ?? DEFAULT_SETTINGS;
  const geometry = getGeometry(workbook, sheet);
  const { ranges, titles } = getPrintArea(
    workbook,
    sheet,
    geometry,
    selectedRanges,
  );
  const layout = createLayout(
    geometry,
    ranges,
    titles,
    settings,
    getPaper(settings.paper),
    sheet.changes,
  );
  const { height, pages, width } = layout;

  if (pages.length === 0) {
    throw new Error('There is nothing to print.');
  }
  if (pages.length > PAGES_MAX) {
    throw new Error(
      `This would take ${pages.length} pages. Select fewer cells and print the selection from their menu.`,
    );
  }
  const canvas = document.createElement('canvas');
  const now = new Date();
  const urls: string[] = [];
  const view = {
    ...geometry,
    bottom: 0,
    frozen: { columns: 0, rows: 0 },
    frozenBottom: 0,
    frozenRight: 0,
    headerWidth: 0,
    height,
    line: 1,
    pixel: 1,
    right: 0,
    scrollLeft: 0,
    scrollTop: 0,
    sheet: { ...sheet, hasGridLines: settings.hasGridLines },
    size: { columns: 0, rows: 0 },
    width,
    workbook,
    zoom: 1,
  };

  const createUrl = (blob: Blob): string => {
    const url = URL.createObjectURL(blob);

    urls.push(url);
    return url;
  };

  await loadImages(sheet);

  try {
    const cells: { picture: Promise<Blob>; rect: Rect }[] = [];
    let size = 0;

    for (const [index, page] of pages.entries()) {
      signal.throwIfAborted();
      onProgress(index + 1, pages.length);

      const rect = drawPage(canvas, view, layout, page, settings.isCentered);

      // Chrome can wait for several seconds before it encodes a PNG
      cells.push({ picture: toBlob(canvas, 'image/webp'), rect });
      // Also lets the visitor use the app meanwhile
      size += (await cells.at(-ENCODED_MAX)?.picture)?.size ?? 0;

      if (size > SIZE_MAX) {
        throw new Error(
          `Only the first ${index} pages can be printed at once. Select fewer cells and print the selection from their menu.`,
        );
      }
    }
    const contents: string[] = [];
    const headerContext = {
      defaultStyle: workbook.styles[0],
      fields: {
        date: now.toLocaleDateString(),
        fileName: title,
        pageCount: pages.length,
        sheetName: sheet.name,
        time: now.toLocaleTimeString([], { timeStyle: 'short' }),
      },
      layout,
      pictures: new Map(
        [...(settings.headerPictures ?? [])].map(([place, picture]) => [
          place,
          { ...picture, url: createUrl(picture.image) },
        ]),
      ),
      settings,
      theme: workbook.theme ?? readTheme(),
    };

    for (const [index, { picture, rect }] of cells.entries()) {
      contents.push(
        `<image height="${rect.height}" href="${createUrl(await picture)}" width="${rect.width}" x="${rect.x}" y="${rect.y}"/>${createHeaderFooter(headerContext, index)}`,
      );
    }
    signal.throwIfAborted();
    const frame = await printFile(
      new Blob([createDocument(title, layout, contents)], {
        type: 'text/html',
      }),
    );
    // The visitor cannot click on the app before the browser has the pages, which take a lot of memory
    window.addEventListener('pointerdown', () => frame.remove(), {
      once: true,
    });
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

function createDocument(
  title: string,
  { height, width }: PrintLayout,
  /** Of the pages. */
  contents: readonly string[],
): string {
  // The names of the fonts and the colors come from the file: they must not load anything
  return `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob:; style-src 'unsafe-inline'">
<title>${escapeXml(title)}</title>
<style>
@page { margin: 0; size: ${width}px ${height}px }
body { margin: 0; print-color-adjust: exact; -webkit-print-color-adjust: exact }
svg { break-inside: avoid; display: block; max-height: ${height}px; width: 100% }${HEADER_CSS}
</style>
${contents.map((content) => `<svg viewBox="0 0 ${width} ${height}">${content}</svg>`).join('\n')}`;
}
