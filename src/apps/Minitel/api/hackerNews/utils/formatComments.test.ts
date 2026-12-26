import { describe, expect, it } from 'vitest';

import { type HackerNewsComment } from './fetchHackerNews';
import { formatComments } from './formatComments';

describe('formatComments', () => {
  function comment(
    id: number,
    text: string | null,
    ...children: HackerNewsComment[]
  ): HackerNewsComment {
    return {
      author: text && 'someone',
      children,
      created_at_i: Date.now() / 1000,
      id,
      text,
    };
  }

  function list(...args: Parameters<typeof formatComments>) {
    return formatComments(...args).map(({ depth, text }) => [depth, ...text]);
  }

  it('lists the comments with their replies, without the removed ones left alone', () => {
    expect(
      list([
        comment(1, 'First', comment(2, 'Reply'), comment(3, null)),
        comment(4, null, comment(5, 'Orphan')),
        comment(6, null),
      ]),
    ).toEqual([
      [0, 'First'],
      [1, 'Reply'],
      [0, '[deleted]'],
      [1, 'Orphan'],
    ]);
  });

  it('follows the order of the site, then the one of the comments', () => {
    expect(
      list([comment(1, 'a'), comment(2, 'b'), comment(3, 'c')], [3, 1]),
    ).toEqual([
      [0, 'c'],
      [0, 'a'],
      [0, 'b'],
    ]);
  });

  it('stops at some depth', () => {
    const nest = (depth: number): HackerNewsComment =>
      comment(depth, 'text', ...(depth < 9 ? [nest(depth + 1)] : []));

    expect(list([nest(0)]).at(-1)).toEqual([4, 'text']);
  });
});
