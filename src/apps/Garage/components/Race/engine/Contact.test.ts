import { describe, expect, it } from 'vitest';

import { Contact } from './Contact';

describe('Contact', () => {
  it('is one shock as long as it lasts, unless it gets harder', () => {
    const contact = new Contact();
    const shocks = [
      [1, 3],
      [1.01, 2.9],
      [1.5, 1],
      [1.6, 6],
      [3, 1],
    ].filter(([time, speed]) => contact.touch(time, speed));

    expect(shocks.map(([time]) => time)).toEqual([1, 1.6, 3]);
    expect(contact.isOn(3.05)).toBe(true);
    expect(contact.isOn(3.2)).toBe(false);
  });
});
