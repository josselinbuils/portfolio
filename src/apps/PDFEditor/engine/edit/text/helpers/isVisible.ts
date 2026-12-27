import { type TextLine } from '../../../../types/Text';
import { drawPage } from '../../../core/drawPage';
import { getFrameBox } from '../../../core/geometry';
import { type PageContent } from '../../content/PageContent';
import { type SeparatedLines } from '../../content/separateLines';

/** In pixels per point. */
const SCALE = 1.5;

/** Whether the page looks different without a line, that nothing covers then. */
export function isVisible(
  content: PageContent,
  { objects, parts }: SeparatedLines,
  line: TextLine,
): boolean {
  const { page, pdfium } = content;
  const pageObjects = content.readObjects();
  const lineObjects = new Set(parts.get(line)?.map(({ object }) => object));
  const draw = () => drawPage(pdfium, page, SCALE, getFrameBox(line)).pixels;
  const pixels = draw();

  content.setObjects(objects.filter((object) => !lineObjects.has(object)));
  const otherPixels = draw();
  content.setObjects(pageObjects);

  return pixels.some((value, index) => value !== otherPixels[index]);
}
