import { describe, expect, it } from 'vitest';

import { htmlToText } from './htmlToText';

describe('htmlToText', () => {
  it.each([
    ['It&#x27;s <i>fine</i><p>&gt; quote', "It's fine\n> quote"],
    [
      'See <a href="https:&#x2F;&#x2F;www.a.com&#x2F;long" rel="nofollow">https:&#x2F;&#x2F;www.a.com&#x2F;lo...</a> now',
      'See a.com now',
    ],
    ['&lt;b&gt; &amp;amp; &copy;', '<b> &amp; &copy;'],
  ])('cleans %j', (html, text) => {
    expect(htmlToText(html)).toBe(text);
  });
});
