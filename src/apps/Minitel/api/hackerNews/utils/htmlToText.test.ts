import { describe, expect, it } from 'vitest';

import { htmlToText } from './htmlToText';

describe('htmlToText', () => {
  it.each([
    ['It&#x27;s <i>fine</i><p>&gt; quote', ["It's fine\n> quote"]],
    ['&lt;b&gt; &amp;amp; &copy;', ['<b> &amp; &copy;']],
    [
      'See <a href="https:&#x2F;&#x2F;www.a.com&#x2F;b_(c)?d=1&amp;e=2" rel="nofollow">https:&#x2F;&#x2F;www.a.com&#x2F;b_...</a> now',
      [
        'See ',
        { label: 'a.com', url: 'https://www.a.com/b_(c)?d=1&e=2' },
        ' now',
      ],
    ],
    [
      '<code>curl https:&#x2F;&#x2F;a.com&#x2F;b</code>',
      ['curl ', { label: 'a.com', url: 'https://a.com/b' }],
    ],
    ['<a href="javascript:alert(1)">Click</a>', ['javascript:alert(1)']],
  ])('cleans %j', (html, text) => {
    expect(htmlToText(html)).toEqual(text);
  });
});
