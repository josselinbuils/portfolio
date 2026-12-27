import { printFile } from '@/apps/shared/utils/printFile';
import { toBlob } from '@/apps/shared/utils/toBlob';

import { loadImages } from '../components/Grid/helpers/drawObjects';
import { readPrintSettings } from '../file/helpers/readPrintSettings';
import { escapeXml, parseXml } from '../file/helpers/xml';
import { getGeometry } from '../store/geometry';
import { type Range, type Sheet, type Workbook } from '../types/Workbook';
import { createLayout, type PrintLayout } from './helpers/createLayout';
import { drawPage } from './helpers/drawPage';
import { getPaper } from './helpers/getPaper';
import { getPrintArea } from './helpers/getPrintArea';

const PAGES_MAX = 200;

/** Prints a sheet or some of its cells, as pictures of its pages. */
export async function printSheet(
  workbook: Workbook,
  sheet: Sheet,
  title: string,
  selectedRanges?: readonly Range[],
): Promise<void> {
  const settings =
    sheet.print ?? readPrintSettings(parseXml('<worksheet></worksheet>'));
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

  await loadImages(sheet);

  try {
    for (const page of pages) {
      drawPage(canvas, view, layout, page, settings.isCentered);
      // Chrome can wait for several seconds before it encodes a PNG
      const picture = await toBlob(canvas, 'image/webp');

      urls.push(URL.createObjectURL(picture));
    }
    await printFile(
      new Blob([createDocument(title, layout, urls)], { type: 'text/html' }),
    );
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

function createDocument(
  title: string,
  { height, width }: PrintLayout,
  urls: readonly string[],
): string {
  return `<!doctype html>
<meta charset="utf-8">
<title>${escapeXml(title)}</title>
<style>
@page { margin: 0; size: ${width}px ${height}px }
body { margin: 0 }
img { break-inside: avoid; display: block; max-height: ${height}px; object-fit: contain; width: 100% }
</style>
${urls.map((url) => `<img alt="" src="${url}">`).join('\n')}`;
}
