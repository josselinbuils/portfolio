import { type Box } from '../../../types/Geometry';
import { type PageInfo } from '../../../types/Page';
import { createStack, type Stack } from '../../../utils/stack';

/** Place of the pages in what is scrolled, in pixels. */
export type Layout = {
  boxes: Box[];
  pages: PageInfo[];
  scale: number;
  stack: Stack;
  width: number;
};

export const PAGE_GAP = 18;

/** For the page width that is the most usual in the document. */
export function getFitScale(pages: PageInfo[], availableWidth: number): number {
  const widths = pages.map(({ width }) => width).toSorted((a, b) => a - b);
  const width = widths.at(Math.floor(widths.length / 2)) ?? 1;

  return Math.max(availableWidth - 2 * PAGE_GAP, 1) / width;
}

/** The pages are in the middle of the available width, or larger than it. */
export function getLayout(
  pages: PageInfo[],
  scale: number,
  availableWidth: number,
): Layout {
  const stack = createStack(
    pages.map(({ height }) => height * scale),
    PAGE_GAP,
  );
  const width = pages.reduce(
    (max, page) => Math.max(max, page.width * scale + 2 * PAGE_GAP),
    availableWidth,
  );

  return {
    boxes: pages.map((page, index) => ({
      height: stack.heights[index],
      width: page.width * scale,
      x: (width - page.width * scale) / 2,
      y: stack.tops[index],
    })),
    pages,
    scale,
    stack,
    width,
  };
}
