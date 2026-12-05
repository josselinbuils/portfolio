import { describe, expect, it } from 'vitest';

import { formatPosts } from './formatPosts';

describe('formatPosts', () => {
  it('maps the Reddit API format to the app format', () => {
    const source = { height: 100, url: 'https://preview/1.jpg', width: 200 };
    const [post] = formatPosts({
      data: {
        children: [
          {
            data: {
              author: 'someone',
              created_utc: Date.now() / 1000 - 3 * 3600,
              num_comments: 12,
              permalink: '/r/test/comments/1',
              preview: { images: [{ source }] },
              score: 42,
              stickied: false,
              subreddit_name_prefixed: 'r/test',
              title: 'Title',
            },
          },
        ],
      },
    });

    expect(post).toEqual({
      author: 'u/someone',
      numComments: 12,
      permalink: '/r/test/comments/1',
      preview: { source },
      score: 42,
      since: '3 hours ago',
      stickied: false,
      subreddit: 'r/test',
      title: 'Title',
    });
  });
});
