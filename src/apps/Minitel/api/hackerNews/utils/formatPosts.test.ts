import { describe, expect, it } from 'vitest';

import { type HackerNewsItem } from './fetchHackerNews';
import { formatPosts } from './formatPosts';

describe('formatPosts', () => {
  const story: HackerNewsItem = {
    by: 'someone',
    descendants: 12,
    id: 1,
    score: 42,
    text: 'It&#x27;s',
    time: Date.now() / 1000 - 3 * 3600,
    title: 'Title',
    type: 'story',
    url: 'https://www.site.com/page?a=b',
  };

  it('maps the Hacker News API format to the app format', () => {
    expect(formatPosts([story])).toEqual([
      {
        author: 'someone',
        commentsPath: 'hackernews/comments/1',
        id: '1',
        images: [],
        link: { site: 'site.com', url: 'https://www.site.com/page?a=b' },
        numComments: 12,
        place: 'Hacker News',
        score: 42,
        since: '3 hours ago',
        text: ["It's"],
        title: 'Title',
        url: 'https://news.ycombinator.com/item?id=1',
      },
    ]);
  });

  it('leaves out what was removed', () => {
    expect(
      formatPosts([
        null,
        { ...story, dead: true },
        { ...story, deleted: true },
      ]),
    ).toEqual([]);
  });

  it('only links to pages', () => {
    const [question, script] = formatPosts([
      { ...story, url: undefined },
      { ...story, url: 'javascript:alert(1)' },
    ]);
    expect(question.link).toBeUndefined();
    expect(script.link).toBeUndefined();
  });

  it('gives no score to the job offers', () => {
    expect(formatPosts([{ ...story, type: 'job' }])[0].score).toBeUndefined();
  });
});
