import { describe, expect, it } from 'vitest';

import { type FeatureOf } from '../types/Feature';
import { setDistance } from './extrusion';

describe('setDistance', () => {
  const extrusion: FeatureOf<'extrude'> = {
    distance: 10,
    id: 'extrude',
    name: 'Extrude',
    operation: 'join',
    sketchId: '',
    targetId: 'body',
    throughAll: false,
    type: 'extrude',
  };
  const sketch: FeatureOf<'sketch'> = {
    id: 'sketch',
    name: 'Sketch',
    offset: 0,
    plane: 'XY',
    shapes: [],
    type: 'sketch',
  };

  it('cuts the body once it goes into its face', () => {
    const cut = setDistance(extrusion, -5, []);

    expect(cut).toMatchObject({ distance: -5, operation: 'cut' });
    expect(setDistance(cut, 5, []).operation).toBe('join');
  });

  it('keeps the operation chosen for the same direction', () => {
    const inwards = { ...extrusion, distance: -5 };

    expect(setDistance(inwards, -6, []).operation).toBe('join');
  });

  it('only changes the direction from a base plane', () => {
    const fromSketch = { ...extrusion, sketchId: 'sketch' };

    expect(setDistance(fromSketch, -5, [sketch])).toEqual({
      ...fromSketch,
      distance: -5,
    });
  });
});
