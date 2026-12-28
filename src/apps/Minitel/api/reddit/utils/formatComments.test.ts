import { describe, expect, it } from 'vitest';

import { type MinitelThread } from '../../../interfaces/MinitelComment';
import { formatComments } from './formatComments';
import { type RedditApiThread } from './RedditListing';

describe('formatComments', () => {
  type Thing = RedditApiThread['data']['children'][number];

  function comment(body: string, ...replies: Thing[]): Thing {
    return {
      data: {
        author: 'someone',
        body,
        created_utc: Date.now() / 1000,
        id: 'abc',
        link_id: 't3_post',
        parent_id: 't3_post',
        permalink: '/r/test/comments/post/title/abc/',
        replies: replies.length > 0 ? { data: { children: replies } } : '',
        score: 1,
      },
    };
  }

  function more(count: number, ...children: string[]): Thing {
    return { data: { children, count, parent_id: 't1_abc' } };
  }

  function getTexts(thread: MinitelThread): unknown[] {
    return thread.map((item) =>
      'count' in item ? item : [...item.text, ...getTexts(item.replies)],
    );
  }

  function format(...children: Thing[]) {
    return getTexts(formatComments({ data: { children } }));
  }

  it('gives the comments with their replies, without the removed ones left alone', () => {
    expect(
      format(
        comment('First', comment('Reply'), comment('[deleted]')),
        comment('[deleted]', comment('Orphan')),
        comment('[removed]', comment('[deleted]')),
        comment('&#x200B;'),
        comment('Last'),
      ),
    ).toEqual([['First', ['Reply']], ['[deleted]', ['Orphan']], ['Last']]);
  });

  it('tells which comments are left out', () => {
    expect(format(comment('First', more(0)), more(5, 'a', 'b'))).toEqual([
      [
        'First',
        {
          count: 0,
          id: 't1_abc',
          url: 'https://www.reddit.com/r/test/comments/post/title/abc/',
        },
      ],
      { count: 5, id: 't1_abc', ids: ['a', 'b'] },
    ]);
  });
});
