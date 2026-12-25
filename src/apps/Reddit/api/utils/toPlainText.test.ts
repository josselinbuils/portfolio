import { describe, expect, it } from 'vitest';

import { toPlainText } from './toPlainText';

describe('toPlainText', () => {
  it.each([
    ['**Bold** and `code`', 'Bold and code'],
    ['# Title\n\n> quote\n* item', 'Title\nquote\nitem'],
    ['See [this page](https://a.com/b_(c)) now', 'See this page) now'],
    ['Source: https://www.lemonde.fr/a/b?c=d.', 'Source: lemonde.fr'],
    ['&#x200B;\n\n3 \\* 2', '3 * 2'],
  ])('cleans %j', (markdown, text) => {
    expect(toPlainText(markdown)).toBe(text);
  });
});
