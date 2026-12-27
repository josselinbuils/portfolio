import {
  type ActionHandle,
  type DestinationHandle,
  type DocumentHandle,
  type LinkHandle,
} from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

/** Place in the document, whose page is an index in PDFium. */
export type Destination = {
  handle: DestinationHandle;
  page: number;
};

const ACTION_GO_TO = 1;

/** The place in the document that a link or a bookmark leads to, whatever the way it is written. */
export function readDestination(
  pdfium: Pdfium,
  document: DocumentHandle,
  destination: DestinationHandle,
  action: ActionHandle,
): Destination | undefined {
  const isElsewhere =
    action && pdfium.FPDFAction_GetType(action) !== ACTION_GO_TO;

  // PDFium also gives the pages of the other files as those of this one
  if (isElsewhere) {
    return undefined;
  }
  const handle =
    destination ||
    (action ? pdfium.FPDFAction_GetDest(document, action) : destination);
  const page = handle ? pdfium.FPDFDest_GetDestPageIndex(document, handle) : -1;

  return page < 0 ? undefined : { handle, page };
}

export function readLinkDestination(
  pdfium: Pdfium,
  document: DocumentHandle,
  link: LinkHandle,
): Destination | undefined {
  return readDestination(
    pdfium,
    document,
    pdfium.FPDFLink_GetDest(document, link),
    pdfium.FPDFLink_GetAction(link),
  );
}
