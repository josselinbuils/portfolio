import { describe, expect, it } from 'vitest';

import { getSearchUrl, getSiteName, MODEL_SITES } from './modelSites';

describe('modelSites', () => {
  const getUrls = (query: string) =>
    MODEL_SITES.map(({ searchUrl }) => getSearchUrl(searchUrl, query));

  it('searches the words on each site', () => {
    expect(getUrls(' vis M3 & écrou/50% ')).toEqual(
      [
        'https://makerworld.com/en/search/models?keyword=',
        'https://www.printables.com/search/models?q=',
        'https://www.thingiverse.com/search?q=',
        'https://www.myminifactory.com/search/?query=',
        'https://cults3d.com/en/search?q=',
        'https://thangs.com/search/',
        'https://grabcad.com/library?softwares=step-slash-iges&query=',
        'https://www.cgtrader.com/3d-models?keywords=',
      ].map((url) => `${url}vis%20M3%20%26%20%C3%A9crou%2F50%25`),
    );
  });

  it('opens the home page without words', () => {
    expect(getUrls(' ')).toEqual([
      'https://makerworld.com',
      'https://www.printables.com',
      'https://www.thingiverse.com',
      'https://www.myminifactory.com',
      'https://cults3d.com',
      'https://thangs.com',
      'https://grabcad.com',
      'https://www.cgtrader.com',
    ]);
  });

  it.each([
    ['https://www.printables.com/model/123-clip', 'Printables'],
    ['https://printables.com/model/123-clip', 'Printables'],
    ['http://WWW.Thingiverse.com/thing:763622', 'Thingiverse'],
    ['https://www.example.com/clip', 'example.com'],
    ['https://printables.com.example.com/clip', 'printables.com.example.com'],
    ['https://printables.com@example.com/clip', 'example.com'],
  ])('knows the site of %s', (url, name) => {
    expect(getSiteName(url)).toBe(name);
  });
});
