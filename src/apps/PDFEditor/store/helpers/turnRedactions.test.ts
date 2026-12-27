import { describe, expect, it } from 'vitest';

import { type PageInfo } from '../../types/Page';
import { turnRedactions } from './turnRedactions';

describe('turnRedactions', () => {
  const box = { height: 10, width: 30, x: 5, y: 20 };
  const redactions = [{ box, id: 1, pageId: 7, stepCount: 0, stepId: 2 }];
  const createPage = (turns: number): PageInfo => ({
    height: turns % 2 === 0 ? 200 : 100,
    id: 7,
    turns,
    version: turns,
    width: turns % 2 === 0 ? 100 : 200,
  });

  it('keeps an area on what it covers', () => {
    const [turned] = turnRedactions(
      redactions,
      [createPage(0)],
      [createPage(1)],
    );

    expect(turned.box).toEqual({ height: 30, width: 10, x: 170, y: 5 });
  });

  it('puts it back with the page', () => {
    const turned = turnRedactions(redactions, [createPage(3)], [createPage(1)]);

    expect(turnRedactions(turned, [createPage(1)], [createPage(3)])).toEqual(
      redactions,
    );
  });

  it('leaves the ones of a page that is not there any more', () => {
    expect(turnRedactions(redactions, [createPage(0)], [])).toEqual(redactions);
  });
});
