import { describe, expect, it } from 'vitest';

import { formatComments } from './formatComments';
import { type RedditApiComment } from './RedditListing';

describe('formatComments', () => {
  function comment(
    body: string | undefined,
    depth: number,
    ...replies: { data: RedditApiComment }[]
  ): { data: RedditApiComment } {
    return {
      data: {
        author: 'someone',
        body,
        created_utc: Date.now() / 1000,
        depth,
        id: 'abc',
        replies: replies.length > 0 ? { data: { children: replies } } : '',
        score: 1,
      },
    };
  }

  it('lists the comments with their replies, without the removed ones left alone', () => {
    const comments = formatComments({
      data: {
        children: [
          comment('First', 0, comment('Reply', 1), comment(undefined, 1)),
          comment('[deleted]', 0, comment('Orphan', 1)),
          comment('[removed]', 0),
          comment('&#x200B;', 0),
          comment('Last', 0),
        ],
      },
    });

    expect(comments.map(({ depth, text }) => [depth, text])).toEqual([
      [0, ['First']],
      [1, ['Reply']],
      [0, ['[deleted]']],
      [1, ['Orphan']],
      [0, ['Last']],
    ]);
  });
});
