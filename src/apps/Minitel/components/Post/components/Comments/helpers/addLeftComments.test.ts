import { describe, expect, it } from 'vitest';

import {
  type MinitelComment,
  type MinitelThread,
} from '../../../../../interfaces/MinitelComment';
import { MORE_COMMENTS_MAX } from '../../../../../sites';
import { addLeftComments } from './addLeftComments';

describe('addLeftComments', () => {
  const ids = Array.from({ length: MORE_COMMENTS_MAX + 2 }, (_, i) => `${i}`);
  const [last, beforeLast] = [ids.at(-1), ids.at(-2)];

  function comment(id: string, ...replies: MinitelThread): MinitelComment {
    return { author: 'someone', id, replies, since: '', text: ['text'] };
  }

  it('keeps the ids that were not asked for, or not answered', () => {
    const comments = [comment('0', { count: 4, id: '0', ids: ['a'] })];
    const answer = [...comments, { count: 8, id: 'post', ids: ['1', '2'] }];

    expect(addLeftComments(answer, { count: 150, id: 'post', ids })).toEqual([
      ...comments,
      { count: 145, id: 'post', ids: ['1', '2', beforeLast, last] },
    ]);
  });

  it('gives only the comments when none is left', () => {
    const comments = [comment('1')];

    expect(
      addLeftComments(comments, { count: 3, id: 'post', ids: ['1', '2'] }),
    ).toEqual(comments);
  });
});
