import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { readPageTurns, wrapTurns } from '../../core/readPageTurns';

export function rotatePages(
  { document, pdfium }: Engine,
  ids: PageId[],
  turns: number,
): void {
  const { handle } = document;
  const rotations = ids.map((id) => readPageTurns(pdfium, handle, id));
  const setRotations = (newRotations: number[]) => {
    ids.forEach((id, index) => {
      pdfium.EPDFDoc_SetPageRotationByObjectNumber(
        handle,
        pdfium.EPDFDoc_GetPageObjectNumberByIndex(handle, id),
        newRotations[index],
      );
    });
    // The ones that stay loaded do not read it again
    document
      .getEditedPages()
      .filter(({ id }) => ids.includes(id))
      .forEach((page) => {
        pdfium.FPDFPage_SetRotation(
          page.handle,
          newRotations[ids.indexOf(page.id)],
        );
      });
  };

  if (ids.length > 0 && turns % 4 !== 0) {
    document.journal.apply({
      pages: ids,
      redo: () =>
        setRotations(rotations.map((rotation) => wrapTurns(rotation + turns))),
      undo: () => setRotations(rotations),
    });
  }
}
