import { type PDFApp } from '../store/PDFApp';
import { type Point } from '../types/Geometry';
import { type PageId } from '../types/Page';
import { type TextLine } from '../types/Text';
import {
  getNearestPlace,
  getRangeText,
  type TextPlace,
  toLetterIndex,
  toTextOffset,
} from './textPlaces';

/** Set on the element of a page, with its identifier. */
export const PAGE_ATTRIBUTE = 'data-page-id';
/** Set on the element of a line of text, with its index in the page. */
export const LINE_ATTRIBUTE = 'data-line';

type DocumentPlace = { pageId: PageId; place: TextPlace };

type SelectedText = {
  from: TextPlace;
  lines: TextLine[];
  pageId: PageId;
  to: TextPlace;
};

/** The place in the text that is the nearest to a point of the screen. */
export function getPlaceOnScreen(
  app: PDFApp,
  { x, y }: Point,
): DocumentPlace | undefined {
  const { contents, pages } = app.getState();
  const element = getPageElements(app).findLast(
    (page, index) => index === 0 || page.getBoundingClientRect().top <= y,
  );
  const pageId = Number(element?.getAttribute(PAGE_ATTRIBUTE));
  const page = pages.find(({ id }) => id === pageId);

  if (!element || !page) {
    return undefined;
  }
  const { left, top, width } = element.getBoundingClientRect();
  const scale = width / page.width;
  const place = getNearestPlace(contents[pageId]?.lines ?? [], {
    x: (x - left) / scale,
    y: (y - top) / scale,
  });

  return place && { pageId, place };
}

export function getSelectedString(app: PDFApp): string {
  return getSelectedTexts(app)
    .map(({ from, lines, to }) => getRangeText(lines, from, to))
    .join('\n');
}

/** The text selected with the browser, for each page. */
export function getSelectedTexts(app: PDFApp): SelectedText[] {
  const selection = document.getSelection();

  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return [];
  }
  const { contents } = app.getState();
  const range = selection.getRangeAt(0);

  return getPageElements(app).flatMap((page) => {
    const pageId = Number(page.getAttribute(PAGE_ATTRIBUTE));
    const lines = contents[pageId]?.lines;
    const elements = range.intersectsNode(page)
      ? [...page.querySelectorAll(`[${LINE_ATTRIBUTE}]`)].filter((element) =>
          range.intersectsNode(element),
        )
      : [];
    const first = elements.at(0);
    const last = elements.at(-1);

    if (!lines || !first || !last) {
      return [];
    }
    return {
      from: toPlace(lines, first, range.startContainer, range.startOffset, 0),
      lines,
      pageId,
      to: toPlace(lines, last, range.endContainer, range.endOffset, Infinity),
    };
  });
}

export function selectPageText(app: PDFApp, pageId: PageId): void {
  const lines = app.getState().contents[pageId]?.lines ?? [];
  const lastLine = lines.at(-1);

  if (lastLine) {
    selectText(
      app,
      { pageId, place: { letterIndex: 0, lineIndex: 0 } },
      {
        pageId,
        place: {
          letterIndex: lastLine.letters.length,
          lineIndex: lines.length - 1,
        },
      },
    );
  }
}

/** Selects with the browser, so that the text can be copied and read aloud. */
export function selectText(
  app: PDFApp,
  from: DocumentPlace,
  to: DocumentPlace,
): void {
  const start = toNodePlace(app, from);
  const end = toNodePlace(app, to);

  if (start && end) {
    document
      .getSelection()
      ?.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
  }
}

/** Selects the word that is the nearest to a point of the screen. */
export function selectWordOnScreen(app: PDFApp, point: Point): void {
  const found = getPlaceOnScreen(app, point);
  const line =
    found &&
    app.getState().contents[found.pageId]?.lines[found.place.lineIndex];

  if (!line) {
    return;
  }
  const { pageId, place } = found;
  const isSpace = ({ text }: { text: string }) => text.trim() === '';
  const { letterIndex, lineIndex } = place;
  const start = line.letters.slice(0, letterIndex).findLastIndex(isSpace) + 1;
  const size = line.letters.slice(letterIndex).findIndex(isSpace);
  const end = size === -1 ? line.letters.length : letterIndex + size;

  selectText(
    app,
    { pageId, place: { letterIndex: start, lineIndex } },
    { pageId, place: { letterIndex: end, lineIndex } },
  );
}

/** Of this window only. */
function getPageElements({ viewer }: PDFApp): HTMLElement[] {
  return [
    ...(viewer.current?.element.querySelectorAll<HTMLElement>(
      `[${PAGE_ATTRIBUTE}]`,
    ) ?? []),
  ];
}

function toNodePlace(
  app: PDFApp,
  { pageId, place }: DocumentPlace,
): undefined | { node: Node; offset: number } {
  const line = app.getState().contents[pageId]?.lines.at(place.lineIndex);
  const element = app.viewer.current?.element.querySelector(
    `[${PAGE_ATTRIBUTE}="${pageId}"] [${LINE_ATTRIBUTE}="${place.lineIndex}"]`,
  );

  if (!line || !element) {
    return undefined;
  }
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let offset = toTextOffset(line, place.letterIndex);
  let node = walker.nextNode() as null | Text;

  while (node && offset > node.length) {
    const next = walker.nextNode() as null | Text;

    if (!next) {
      return { node, offset: node.length };
    }
    offset -= node.length;
    node = next;
  }
  return node ? { node, offset } : { node: element, offset: 0 };
}

/** `defaultOffset` is the one of a line that is wholly selected. */
function toPlace(
  lines: TextLine[],
  element: Element,
  container: Node,
  offset: number,
  defaultOffset: number,
): TextPlace {
  const lineIndex = Number(element.getAttribute(LINE_ATTRIBUTE));
  let textOffset = defaultOffset;

  if (element.contains(container)) {
    const range = document.createRange();
    range.setStart(element, 0);
    range.setEnd(container, offset);
    textOffset = range.toString().length;
  }
  return {
    letterIndex: toLetterIndex(lines[lineIndex], textOffset),
    lineIndex,
  };
}
