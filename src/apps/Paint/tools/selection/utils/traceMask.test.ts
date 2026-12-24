import { describe, expect, it } from 'vitest';

import { traceMask } from './traceMask';

describe('traceMask', () => {
  function trace(...rows: string[]): string {
    return traceMask(
      Uint8Array.from(rows.join(''), (char) => (char === '#' ? 1 : 0)),
      rows[0].length,
      rows.length,
    );
  }

  it('merges the aligned edges of a rectangle', () => {
    expect(trace('....', '.##.', '.##.')).toBe('M1 1H3V3H1Z');
  });

  it('gives a loop to each hole, in the other direction', () => {
    expect(trace('###', '#.#', '###')).toBe('M0 0H3V3H0ZM1 1V2H2V1Z');
  });

  it('keeps apart two regions that touch at a corner', () => {
    expect(trace('#.', '.#')).toBe('M0 0H1V1H0ZM1 1H2V2H1Z');
  });

  it('returns an empty path for an empty mask', () => {
    expect(trace('..', '..')).toBe('');
  });
});
