import { describe, expect, it } from 'vitest';

import { markdownToText } from './markdownToText';

describe('markdownToText', () => {
  it.each([
    ['**Bold** and `code`', ['Bold and code']],
    ['# Title\n\n> quote\n* item', ['Title\nquote\nitem']],
    ['&#x200B;\n\n3 \\* 2', ['3 * 2']],
    ['&#x200B;', []],
    ['[script](javascript:alert(1))', ['script']],
  ])('cleans %j', (markdown, text) => {
    expect(markdownToText(markdown)).toEqual(text);
  });

  it.each([
    [
      '[this **page**](https://a.com/b_(c))',
      'this page',
      'https://a.com/b_(c)',
    ],
    ['[b](https://a.com/b_\\(c\\) "Title")', 'b', 'https://a.com/b_(c)'],
    ['[https://a.com/b](https://a.com/b)', 'a.com', 'https://a.com/b'],
    ['[r/aww](/r/aww)', 'r/aww', 'https://www.reddit.com/r/aww'],
    ['https://www.a.com/__b__?c=d', 'a.com', 'https://www.a.com/__b__?c=d'],
    ['https://a.com/b\\_c', 'a.com', 'https://a.com/b_c'],
    ['**https://a.com/b**', 'a.com', 'https://a.com/b'],
    ['https://i.redd.it/unknown.png', 'i.redd.it', undefined],
  ])('keeps the link of %j', (markdown, label, url = markdown) => {
    const link = { label, url };
    expect(markdownToText(`See ${markdown}.`)).toEqual(['See ', link, '.']);
  });

  describe('pictures', () => {
    const still = 'https://preview.redd.it/abc.gif?width=320&format=png8';
    const url = 'https://preview.redd.it/abc.jpeg?width=320&s=1';
    const media = {
      abc: {
        p: [{ u: url, x: 320, y: 240 }],
        s: { u: 'https://preview.redd.it/abc.jpeg?s=2', x: 640, y: 480 },
      },
      failed: {},
      gif: {
        p: [{ u: still, x: 320, y: 240 }],
        s: { gif: 'https://i.redd.it/gif.gif', x: 640, y: 480 },
      },
      other: { s: { u: 'https://a.com/b.png', x: 1, y: 1 } },
    };
    const picture = { height: 240, stillUrl: undefined, url, width: 320 };

    it.each([
      ['Look\n\nhttps://preview.redd.it/abc.jpeg?s=3', ['Look\n', picture]],
      ['![img](abc)', [picture]],
      [
        '[A cat](https://preview.redd.it/my-cat-v0-abc.jpeg?s=3)',
        [picture, '\nA cat'],
      ],
      [
        '![gif](gif)',
        [{ ...picture, stillUrl: still, url: 'https://i.redd.it/gif.gif' }],
      ],
      [
        '![gif](giphy|xyz|downsized)',
        [
          {
            height: 200,
            stillUrl: 'https://media.giphy.com/media/xyz/200_s.gif',
            url: 'https://media.giphy.com/media/xyz/200.webp',
          },
        ],
      ],
    ])('shows %j', (markdown, text) => {
      expect(markdownToText(markdown, media)).toEqual(text);
    });

    it.each(['failed', 'other', 'unknown', 'toString'])(
      'leaves the medium %s out',
      (id) => {
        expect(markdownToText(`![img](${id})`, media)).toEqual(['img']);
      },
    );
  });
});
