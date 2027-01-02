import { describe, expect, it } from 'vitest';

import { keepTogether } from './format';

describe('keepTogether', () => {
  it('keeps numbers with their units and months', () => {
    expect(
      keepTogether('Silent for 1 h 36 min since Fri 1 Jan, 21:24, at 204 V.'),
    ).toBe(
      'Silent for 1\u00A0h\u00A036\u00A0min since Fri 1\u00A0Jan, 21:24, at 204\u00A0V.',
    );
  });

  it('leaves the other words alone', () => {
    const text = 'Since 11:33 and 2 more, at 11:56. It stops.';
    expect(keepTogether(text)).toBe(text);
  });
});
