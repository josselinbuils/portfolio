import { describe, expect, it } from 'vitest';

import { findItem } from '../../../utils/stack';
import { getFitScale, getLayout } from './getLayout';

describe('getLayout', () => {
  const createPage = (id: number, width: number, height: number) => ({
    height,
    id,
    turns: 0,
    version: 0,
    width,
  });
  const PAGES = [
    createPage(0, 100, 200),
    createPage(1, 300, 100),
    createPage(2, 100, 200),
  ];

  it('puts the pages one under another, in the middle', () => {
    const { boxes, stack, width } = getLayout(PAGES, 2, 1000);

    expect(width).toBe(1000);
    expect(boxes.map(({ x, y }) => [x, y])).toEqual([
      [400, 12],
      [200, 424],
      [400, 636],
    ]);
    expect(stack.height).toBe(1048);
  });

  it('is as large as the largest page', () => {
    expect(getLayout(PAGES, 4, 1000).width).toBe(1224);
  });

  it('finds the page at a height', () => {
    const { stack } = getLayout(PAGES, 2, 1000);

    expect([0, 12, 423, 424, 635, 5000].map((y) => findItem(stack, y))).toEqual(
      [0, 0, 0, 1, 1, 2],
    );
  });

  it('fits the usual width, not the one of a single large page', () => {
    expect(getFitScale(PAGES, 224)).toBe(2);
  });
});
