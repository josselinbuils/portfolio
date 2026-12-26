import { describe, expect, it } from 'vitest';

import { formatPosts } from './formatPosts';
import { type RedditApiPost } from './RedditListing';

describe('formatPosts', () => {
  const apiPost: RedditApiPost = {
    author: 'someone',
    created_utc: Date.now() / 1000 - 3 * 3600,
    id: 'abc',
    num_comments: 12,
    over_18: false,
    permalink: '/r/test/comments/1',
    score: 42,
    selftext: '**Hello**',
    subreddit: 'test',
    subreddit_name_prefixed: 'r/test',
    title: 'Title',
  };

  function format(post: Partial<RedditApiPost>) {
    return formatPosts({
      data: { children: [{ data: { ...apiPost, ...post } }] },
    });
  }

  function resolution(width: number) {
    return { height: width, url: `https://preview/${width}`, width };
  }

  it('maps the Reddit API format to the app format', () => {
    expect(format({})).toEqual([
      {
        author: 'u/someone',
        commentsPath: 'reddit/test/comments/abc',
        id: 'abc',
        images: [],
        numComments: 12,
        place: 'r/test',
        score: 42,
        since: '3 hours ago',
        text: 'Hello',
        title: 'Title',
        url: 'https://www.reddit.com/r/test/comments/1',
      },
    ]);
  });

  it('picks a small and a large picture', () => {
    const [post] = format({
      preview: {
        images: [
          {
            resolutions: [resolution(108), resolution(320), resolution(1080)],
            source: resolution(4000),
          },
        ],
      },
    });

    expect(post.images).toEqual([
      {
        height: 1080,
        photoUrl: 'https://preview/1080',
        thumbnailUrl: 'https://preview/320',
        width: 1080,
      },
    ]);
  });

  it('lists the pictures of a gallery in its order', () => {
    const media = (u: string) => ({ s: { u, x: 10, y: 10 } });
    const [post] = format({
      gallery_data: {
        items: [{ media_id: 'b' }, { media_id: 'gone' }, { media_id: 'a' }],
      },
      media_metadata: { a: media('A'), b: media('B') },
    });

    expect(post.images.map(({ photoUrl }) => photoUrl)).toEqual(['B', 'A']);
  });

  it.each([
    ['https://www.lemonde.fr/a?b=c', 'lemonde.fr'],
    ['https://notreddit.com/a', 'notreddit.com'],
    ['https://www.reddit.com/r/test/comments/1', undefined],
    ['https://www.reddit.com/gallery/abc', undefined],
    ['https://i.redd.it/a.jpg', undefined],
    ['https://v.redd.it/a', undefined],
    ['/r/other/comments/2', undefined],
    ['javascript:alert(1)', undefined],
  ])('links to the pages outside Reddit only: %s', (url, site) => {
    expect(format({ url })[0].link?.site).toBe(site);
  });

  it('leaves the adult posts out', () => {
    expect(format({ over_18: true })).toEqual([]);
  });
});
