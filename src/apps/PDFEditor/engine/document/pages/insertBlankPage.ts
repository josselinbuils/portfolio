import { type PageId } from '../../../types/Page';
import { type Engine } from '../../core/Engine';
import { getPendingChanges } from '../getPendingChanges';
import { setPageIds } from './setPageIds';

export function insertBlankPage(engine: Engine, index: number): PageId {
  const { document, pdfium } = engine;
  const { handle, pageIds, state } = document;
  const { height, width } = state.pages[Math.max(0, index - 1)];
  const id = pdfium.FPDF_GetPageCount(handle);

  if (!pdfium.EPDFPage_InsertBlankRaw(handle, id, width, height, 0)) {
    throw new Error('This page could not be added.');
  }
  getPendingChanges(document).addedPages.add(id);
  setPageIds(document, pageIds.toSpliced(index, 0, id));

  return id;
}
