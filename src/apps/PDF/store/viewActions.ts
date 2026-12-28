import { type LinkTarget } from '../types/Outline';
import { type PageId } from '../types/Page';
import { attempt } from './messages';
import { type PDFApp } from './PDFApp';

/** 150% of the real size. */
const FIT_SCALE_MAX = 2;
const ZOOM_FACTOR = 1.25;

export function fitWidth({ setState }: PDFApp): void {
  setState({ fitScaleMax: FIT_SCALE_MAX });
}

/** Goes to a place of the document, or opens an address in another tab. */
export function followLink({ setState }: PDFApp, target: LinkTarget): void {
  if (target.type === 'page') {
    setState({ scrollRequest: { pageId: target.pageId, y: target.y } });
  } else {
    window.open(target.url, '_blank', 'noopener,noreferrer');
  }
}

/** The place that a link of a page leads to can have moved since the page was read. */
export async function followPageLink(
  app: PDFApp,
  pageId: PageId,
  index: number,
): Promise<void> {
  await attempt(app, async () => {
    const link = (await app.engine.getLinks(pageId)).at(index);

    if (link) {
      followLink(app, link.target);
    }
  });
}

/** The numbers are those of the pages, from 1. Another one goes to the nearest page. */
export function goToPage(
  { getState, setState }: PDFApp,
  pageNumber: number,
): void {
  const { pages } = getState();
  const page = pages.at(
    Math.min(Math.max(Math.round(pageNumber), 1), pages.length) - 1,
  );

  if (page) {
    setState({ scrollRequest: { pageId: page.id } });
  }
}

export function zoom(
  { getState, viewer }: PDFApp,
  direction: 'in' | 'out',
): void {
  const { scale } = getState();

  viewer.current?.setScale(
    direction === 'in' ? scale * ZOOM_FACTOR : scale / ZOOM_FACTOR,
  );
}
