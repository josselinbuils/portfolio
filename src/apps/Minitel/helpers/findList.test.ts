import { describe, expect, it } from 'vitest';

import { findList } from './findList';

describe('findList', () => {
  it.each([
    ['minitel', undefined],
    ['HackerNews', { section: 'Top', site: 'hackernews' }],
    ['hn', { section: 'Top', site: 'hackernews' }],
    ['Reddit', { filter: 'hot', section: 'popular', site: 'reddit' }],
    ['Cats', { filter: 'hot', section: 'cats', site: 'reddit' }],
  ])('opens %s', (code, list) => {
    expect(findList(code)).toEqual(list);
  });
});
