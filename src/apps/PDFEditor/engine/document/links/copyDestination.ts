import {
  type DestinationHandle,
  type DocumentHandle,
} from '../../core/handles';
import { type Pdfium } from '../../core/loadPdfium';

const VIEW_XYZ = 1;
const VIEW_FIT = 2;

/** The same place in another page, known by the number of its object. */
export function copyDestination(
  pdfium: Pdfium,
  destination: DestinationHandle,
  document: DocumentHandle,
  pageNumber: number,
): DestinationHandle {
  return pdfium.withMemory((allocator) => {
    const countPointer = allocator.empty(4);
    const parameters = allocator.empty(16);
    const view = pdfium.FPDFDest_GetView(destination, countPointer, parameters);
    const [count] = pdfium.readInts(countPointer, 1);

    if (view !== VIEW_XYZ) {
      return pdfium.EPDFDest_CreateViewByObjectNumber(
        document,
        pageNumber,
        view || VIEW_FIT,
        parameters,
        count,
      );
    }
    const [x, y, zoom] = pdfium.readFloats(parameters, 3);
    const nullParameters = pdfium.EPDFDest_GetViewNullParams(destination);
    const isGiven = (index: number) =>
      Number(index < count && !(nullParameters & (1 << index)));

    return pdfium.EPDFDest_CreateXYZByObjectNumber(
      document,
      pageNumber,
      isGiven(0),
      x,
      isGiven(1),
      y,
      isGiven(2),
      zoom,
    );
  });
}
