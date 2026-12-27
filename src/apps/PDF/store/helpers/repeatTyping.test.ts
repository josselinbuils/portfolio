import { describe, expect, it } from 'vitest';

import { repeatTyping } from './repeatTyping';

describe('repeatTyping', () => {
  const TEXT = 'aa bb cc dd';
  const LINE = { end: 5, start: 3 };

  it('adds in the text what was typed after one of its lines', () => {
    expect(repeatTyping(TEXT, LINE, 'bb', 'bb x')).toEqual({
      offset: 7,
      text: 'aa bb x cc dd',
    });
  });

  it('replaces the line', () => {
    expect(repeatTyping(TEXT, LINE, 'bb', 'x')).toEqual({
      offset: 4,
      text: 'aa x cc dd',
    });
  });
});
