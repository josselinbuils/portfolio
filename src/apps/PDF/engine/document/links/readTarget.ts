import { type LinkTarget } from '../../../types/Outline';
import { type Engine } from '../../core/Engine';
import { transformPoint } from '../../core/geometry';
import { type ActionHandle } from '../../core/handles';
import { getMovedPlace } from './movedPlaces';
import { type Destination } from './readDestination';

const ACTION_ADDRESS = 3;
const ADDRESS_PROTOCOLS = ['http:', 'https:', 'mailto:'];
/** The views whose first parameter is a place from the left: XYZ and FitR. */
const LEFT_VIEWS = [1, 5];
/** Index of the top of the view in its parameters. */
const TOP_INDEXES: Partial<Record<number, number>> = {
  // XYZ
  1: 1,
  // FitH
  3: 0,
  // FitR
  5: 3,
  // FitBH
  7: 0,
};

export function readAddress(address: string): LinkTarget | undefined {
  // The files often leave out the start of the addresses of websites
  const url = URL.parse(
    /^www\./i.test(address) ? `http://${address}` : address,
  );

  return url && ADDRESS_PROTOCOLS.includes(url.protocol)
    ? { type: 'address', url: url.href }
    : undefined;
}

/** Gives nothing for what the app does not follow: the other files, programs and scripts. */
export function readTarget(
  engine: Engine,
  destination: Destination | undefined,
  action: ActionHandle,
): LinkTarget | undefined {
  const { document, pdfium } = engine;

  if (destination) {
    return document.pageIds.includes(destination.page)
      ? {
          pageId: destination.page,
          type: 'page',
          y: getTop(engine, destination),
        }
      : undefined;
  }
  if (action && pdfium.FPDFAction_GetType(action) === ACTION_ADDRESS) {
    return readAddress(
      pdfium.readText('utf-8', (buffer, size) =>
        pdfium.FPDFAction_GetURIPath(document.handle, action, buffer, size),
      ),
    );
  }
}

/** What is shown at the top of the window, in the page as it is shown. */
function getTop(
  { document, pdfium }: Engine,
  { handle, page }: Destination,
): number {
  const { box, matrix } = document.getPageGeometry(page);

  return pdfium.withMemory((allocator) => {
    const count = allocator.empty(4);
    const parameters = allocator.empty(16);
    const view = pdfium.FPDFDest_GetView(handle, count, parameters);
    const topIndex = TOP_INDEXES[view];
    const isGiven = (index: number) =>
      index < pdfium.readInts(count, 1)[0] &&
      !(pdfium.EPDFDest_GetViewNullParams(handle) & (1 << index));

    if (topIndex === undefined || !isGiven(topIndex)) {
      return 0;
    }
    const values = pdfium.readFloats(parameters, 4);
    const place = getMovedPlace(document, page, {
      x: LEFT_VIEWS.includes(view) && isGiven(0) ? values[0] : undefined,
      y: values[topIndex],
    });
    const { y } = transformPoint(matrix, { x: place.x ?? 0, y: place.y });
    return Math.min(Math.max(0, y), box.height);
  });
}
