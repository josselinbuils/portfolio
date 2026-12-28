import { describe, expect, it } from 'vitest';

import { type FeatureOf } from '../types/Feature';
import { changeHoles, getHoleSizes } from './screws';

describe('screws', () => {
  const settings: FeatureOf<'hole'> = {
    depth: 10,
    holes: [],
    id: 'holes',
    kind: 'plain',
    name: 'Holes',
    play: 0.4,
    screw: 'M3',
    throughAll: true,
    type: 'hole',
  };

  it('adds the play to a head, but not to the hole of an insert', () => {
    expect(getHoleSizes({ ...settings, kind: 'counterbore' })).toEqual({
      diameter: 3.4,
      head: { depth: 3.4, width: 5.9 },
    });
    expect(getHoleSizes({ ...settings, kind: 'insert' })).toEqual({
      diameter: 4,
    });
  });

  it('makes the holes as deep as the inserts, unless another depth is set', () => {
    const insert = changeHoles(settings, { kind: 'insert' });
    expect(insert).toMatchObject({ depth: 6.7, throughAll: false });

    expect(changeHoles(insert, { screw: 'M4' }).depth).toBe(9.1);
    expect(changeHoles({ ...insert, depth: 8 }, { screw: 'M4' }).depth).toBe(8);
    expect(changeHoles(insert, { kind: 'plain' }).throughAll).toBe(true);
  });
});
