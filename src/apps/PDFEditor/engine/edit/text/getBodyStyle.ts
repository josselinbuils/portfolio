import { type TextStyle } from '../../../types/Text';
import { multiply } from '../../core/geometry';
import { type PageContent } from '../content/PageContent';
import { readPageText } from '../content/readPageText';
import { type DocumentFonts } from '../fonts/DocumentFonts';
import { getTextColor, TEXT_MODE } from './textColor';

/** The style of most letters of a page, with a font that comes with the app. */
export function getBodyStyle(
  content: PageContent,
  fonts: DocumentFonts,
): TextStyle | undefined {
  const { page, pdfium } = content;
  const counts = new Map<string, number>();

  readPageText(content).objects.forEach(({ letters, matrix, size }, object) => {
    if (
      pdfium.FPDFTextObj_GetTextRenderMode(object) === TEXT_MODE.invisible ||
      letters.every((letter) => letter.trim() === '')
    ) {
      return;
    }
    const [, , c, d] = multiply(matrix, page.matrix);
    const { family, isBold, isItalic } = fonts.getInfo(
      pdfium.FPDFTextObj_GetFont(object),
    );
    const style = JSON.stringify({
      color: getTextColor(pdfium, object),
      font: family,
      isBold,
      isItalic,
      size: Math.round(Math.hypot(c, d) * size * 10) / 10,
    } satisfies TextStyle);

    counts.set(style, (counts.get(style) ?? 0) + letters.length);
  });
  const body = [...counts].toSorted(([, a], [, b]) => b - a).at(0);

  return body && (JSON.parse(body[0]) as TextStyle);
}
