import { type TextLine } from '../../../../types/Text';
import { findTextCopies } from '../../content/findTextCopies';
import { type PageContent } from '../../content/PageContent';
import { type PageText } from '../../content/readPageText';
import { TEXT_MODE } from '../textColor';
import { checkScript } from '../toLetters';

const MAX_UNREADABLE_PART = 0.25;
const UNREADABLE = /[\uFFFD\p{Co}]/u;

/** Refuses the lines that could not be changed properly. */
export function checkLine(
  content: PageContent,
  text: PageText,
  line: TextLine,
): void {
  const { pdfium } = content;
  const glyphs = text.glyphs.get(line) ?? [];
  const objects = new Set(glyphs.flatMap((glyph) => glyph?.object ?? []));
  const modes = [...objects].map((object) =>
    pdfium.FPDFTextObj_GetTextRenderMode(object),
  );

  checkScript(line.letters.map((letter) => letter.text).join(''));

  if (modes.length > 0 && modes.every((mode) => mode === TEXT_MODE.invisible)) {
    throw new Error('This text is part of a picture and cannot be changed.');
  }
  if (modes.some((mode) => mode > TEXT_MODE.invisible)) {
    throw new Error('This text cuts out a drawing and cannot be changed.');
  }
  const unreadableCount = line.letters.filter(({ text: letter }) =>
    UNREADABLE.test(letter),
  ).length;

  if (
    unreadableCount > line.letters.length * MAX_UNREADABLE_PART ||
    line.letters.some(
      ({ text: letter }, index) => letter.trim() !== '' && !glyphs[index],
    )
  ) {
    throw new Error(
      'The file does not say which letters this text is made of, so it cannot be changed.',
    );
  }

  if (findTextCopies(content, text, [...objects]).length > 0) {
    throw new Error(
      'This text is drawn several times at the same place and cannot be changed.',
    );
  }
}
