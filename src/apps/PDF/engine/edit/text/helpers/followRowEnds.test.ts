import { describe, expect, it } from 'vitest';

import { alignLetters } from '../alignLetters';
import { followRowEnds } from './followRowEnds';

describe('followRowEnds', () => {
  /** Changes several times a text of two lines, and gives them back. */
  const change = (...texts: string[]) => {
    const own = Array.from('aa bb cc dd');
    let previous = own;
    const ownEnds = [{ isLost: false, offset: 6 }];
    let ends = ownEnds;

    for (const text of texts) {
      const next = Array.from(text);

      ends = followRowEnds(ends, ownEnds, {
        matches: alignLetters(own, next),
        next,
        previous,
      });
      previous = next;
    }
    const text = previous.join('');
    return [text.slice(0, ends[0].offset), text.slice(ends[0].offset)];
  };

  it('keeps what is typed at the end of a line on this line', () => {
    expect(change('aa bb  cc dd', 'aa bb x cc dd', 'aa bb x y cc dd')).toEqual([
      'aa bb x y ',
      'cc dd',
    ]);
    // The same letter as the one that starts the next line
    expect(change('aa bb  cc dd', 'aa bb c cc dd')).toEqual([
      'aa bb c ',
      'cc dd',
    ]);
  });

  it('keeps what is typed at the start of a line on this line', () => {
    expect(change('aa bb xcc dd', 'aa bb x cc dd')).toEqual([
      'aa bb ',
      'x cc dd',
    ]);
  });

  it('finds the end again after it was deleted', () => {
    expect(change('aa dd')).toEqual(['aa ', 'dd']);
    expect(change('aa dd', 'aa bb cc dd')).toEqual(['aa bb ', 'cc dd']);
  });
});
