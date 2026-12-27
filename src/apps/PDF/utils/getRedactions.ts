import { type PDFState, type Redaction } from '../store/PDFApp';

/** Without those of the pages that were deleted, which come back with their page. */
export function getRedactions({
  pages,
  redactions,
}: Pick<PDFState, 'pages' | 'redactions'>): Redaction[] {
  return redactions.filter(({ pageId }) =>
    pages.some(({ id }) => id === pageId),
  );
}
