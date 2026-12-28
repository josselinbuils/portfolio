import { describe, expect, it } from 'vitest';

import { type MinitelComment } from '../../../interfaces/MinitelComment';
import { limitComments } from './limitComments';

describe('limitComments', () => {
  function comment(id: string, ...replies: MinitelComment[]): MinitelComment {
    return { author: 'someone', id, replies, since: '', text: ['text'] };
  }

  const comments = [
    comment('a', comment('b'), comment('c')),
    comment('d'),
    comment('e', comment('f')),
  ];

  it('tells how many comments are left', () => {
    expect(limitComments(comments, 2, 'url')).toEqual([
      comments[0],
      { count: 3, id: 'more', url: 'url' },
    ]);
  });

  it('keeps them all when there are few', () => {
    expect(limitComments(comments, 6, 'url')).toEqual(comments);
  });
});
