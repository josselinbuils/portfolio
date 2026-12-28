import { type StepId } from '../../../../types/Document';
import { type TextLine } from '../../../../types/Text';
import { type PageContent } from '../../content/PageContent';
import { type PageText } from '../../content/readPageText';
import { type DocumentFonts } from '../../fonts/DocumentFonts';
import { type TextStart } from '../createTextEditor';
import { LineSession } from '../LineSession';
import { findParagraph } from './findParagraph';
import { findSingleLine } from './findSingleLine';
import { readRows } from './readRows';

/** Of a paragraph, so that each key stays fast. */
const MAX_LETTERS = 2800;

/** With its paragraph, unless one of its lines cannot be changed. */
export function openLine(
  content: PageContent,
  text: PageText,
  fonts: DocumentFonts,
  line: TextLine,
  stepId: StepId,
  { canPush, isAlone = false, isWrapped }: TextStart = {},
): LineSession {
  const open = (paragraph?: ReturnType<typeof findParagraph>) =>
    new LineSession(
      content,
      text,
      fonts,
      line,
      stepId,
      paragraph,
      isWrapped,
      canPush,
    );
  const rows = isAlone ? [] : readRows(content, text, line);
  const paragraph = findParagraph(rows, line) ?? findSingleLine(rows, line);
  const letterCount =
    paragraph?.rows.reduce((sum, row) => sum + row.line.letters.length, 0) ?? 0;

  if (paragraph && letterCount <= MAX_LETTERS) {
    try {
      return open(paragraph);
    } catch {
      // The line alone may still be changed
    }
  }
  return open();
}
