import { type PageInfo } from '../types/Page';
import { type PageObject } from '../types/PageObject';
import { type TextLine } from '../types/Text';

/** Part of a page that its pictures cover when it was scanned. */
const SCAN_COVER = 0.7;

/** Whether the page is only made of pictures, some scanners making several ones. */
export function isScan(
  page: PageInfo,
  { lines, objects }: { lines: TextLine[]; objects: PageObject[] },
): boolean {
  const cover = objects
    .filter(({ type }) => type === 'picture')
    .reduce((sum, { frame }) => sum + frame.width * frame.height, 0);

  return lines.length === 0 && cover > SCAN_COVER * page.width * page.height;
}
