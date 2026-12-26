import { describe, expect, it } from 'vitest';

import { type FeatureOf, type Point3 } from '../types/Feature';
import { type Plane } from '../types/Model';
import {
  getDirection,
  getExtent,
  getMissingPart,
  setDistance,
  setExtent,
} from './extrusion';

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

describe('getMissingPart', () => {
  it('asks for one thing at a time', () => {
    const face = {
      bodyId: 'body',
      center: [0, 0, 0] as Point3,
      count: 6,
      index: 0,
      normal: [0, 0, 1] as Point3,
    };
    const end = { offset: 0 };
    const pickedEnd = { offset: 0, ref: { ...face, kind: 'face' as const } };
    const otherSide = { distance: 0, end, throughAll: false };
    const start = { from: 'face' as const, offset: 0 };

    expect(getMissingPart({ ...extrusion, end })).toBe('profile');
    expect(getMissingPart({ ...extrusion, end, face, start })).toBe('start');
    expect(
      getMissingPart({
        ...extrusion,
        end,
        face,
        otherSide,
        start: { ...start, face },
      }),
    ).toBe('end');
    expect(
      getMissingPart({ ...extrusion, end: pickedEnd, face, otherSide }),
    ).toBe('otherEnd');
    expect(getMissingPart({ ...extrusion, end: pickedEnd, face })).toBe(
      undefined,
    );
  });
});

describe('getDirection', () => {
  it('goes to the side of what stops it', () => {
    const axis: Plane = { normal: [0, 0, 1], origin: [0, 0, 20] };
    const getSide = (point: Point3) =>
      getDirection(
        {
          distance: 10,
          end: {
            offset: 0,
            ref: {
              bodyId: 'body',
              center: point,
              count: 12,
              end: 'first',
              index: 0,
              kind: 'corner',
              point,
            },
          },
          throughAll: false,
        },
        axis,
      );

    expect(getSide([50, 0, 30])).toBe(1);
    expect(getSide([50, 0, 10])).toBe(-1);
    expect(getDirection({ distance: -5, throughAll: true }, axis)).toBe(-1);
  });
});

describe('setDistance', () => {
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

describe('setExtent', () => {
  const cut: FeatureOf<'extrude'> = {
    ...extrusion,
    distance: -5,
    operation: 'cut',
  };

  it('gives the extent that is chosen', () => {
    (['end', 'symmetric', 'throughAll', 'twoSides', 'distance'] as const)
      .reduce<FeatureOf<'extrude'>[]>(
        (results, extent) => [
          ...results,
          setExtent(results.at(-1) ?? cut, extent, []),
        ],
        [],
      )
      .forEach((result, index) =>
        expect(getExtent(result)).toBe(
          ['end', 'symmetric', 'throughAll', 'twoSides', 'distance'][index],
        ),
      );
  });

  it('goes into the body again to cut it from a single side', () => {
    const symmetric = setExtent(cut, 'symmetric', []);

    expect(symmetric).toMatchObject({ distance: 5, isSymmetric: true });
    expect(setExtent(symmetric, 'distance', []).distance).toBe(-5);
    expect(
      setExtent({ ...symmetric, sketchId: 'sketch' }, 'distance', [sketch])
        .distance,
    ).toBe(5);
  });

  it('keeps the operation when it goes both ways', () => {
    const twoSides = setExtent(cut, 'twoSides', []);

    expect(setDistance(twoSides, 5, []).operation).toBe('cut');
    expect(setDistance(setExtent(cut, 'symmetric', []), -5, []).operation).toBe(
      'cut',
    );
  });
});
