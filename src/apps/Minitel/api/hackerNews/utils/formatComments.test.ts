import { describe, expect, it } from 'vitest';

import {
  type MinitelComment,
  type MinitelThread,
} from '../../../interfaces/MinitelComment';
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

  function getTexts(thread: MinitelThread): unknown[] {
    return thread.map((item) =>
      'count' in item ? item : [...item.text, ...getTexts(item.replies)],
    );
  }

  function format(...args: Parameters<typeof formatComments>) {
    return getTexts(formatComments(...args));
  }

  it('gives the comments with their replies, without the removed ones left alone', () => {
    expect(
      format([
        comment(1, 'First', comment(2, 'Reply'), comment(3, null)),
        comment(4, null, comment(5, 'Orphan')),
        comment(6, null),
      ]),
    ).toEqual([
      ['First', ['Reply']],
      ['[deleted]', ['Orphan']],
    ]);
  });

  it('follows the order of the site, then the one of the comments', () => {
    expect(
      format([comment(1, 'a'), comment(2, 'b'), comment(3, 'c')], [3, 1]),
    ).toEqual([['c'], ['a'], ['b']]);
  });

  it('keeps the deepest replies next to each other', () => {
    const nest = (depth: number): HackerNewsComment =>
      comment(depth, `${depth}`, ...(depth < 13 ? [nest(depth + 1)] : []));

    let [thread] = [formatComments([nest(0)])];

    for (let depth = 0; depth < 10; depth++) {
      thread = thread[0].replies as MinitelComment[];
    }
    expect(getTexts(thread)).toEqual([['10'], ['11'], ['12'], ['13']]);
  });
});
