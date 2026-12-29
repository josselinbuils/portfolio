import { describe, expect, it } from 'vitest';

import { type FaceRef } from '../types/Feature';
import { type Body } from '../types/Model';
import { createCut, findCutAxis } from './cutAxis';

describe('cutAxis', () => {
  const body: Body = {
    edges: [],
    faces: [],
    id: 'body',
    lines: new Float32Array(),
    normals: new Float32Array(),
    triangles: new Uint32Array(),
    vertices: new Float32Array([-10, 0, 5, 30, 20, 45]),
  };
  const left: FaceRef = {
    bodyId: 'other',
    center: [-10, 10, 25],
    count: 6,
    index: 0,
    normal: [-1, 0, 0],
  };

  it('goes from the lowest point of the body to its lid', () => {
    expect(findCutAxis({ bodyId: 'body', plane: 'XY' }, [body])).toEqual({
      length: 40,
      normal: [0, 0, 1],
      origin: [10, 10, 5],
    });
    expect(findCutAxis({ bodyId: 'body', plane: left }, [body])).toEqual({
      length: 40,
      normal: [-1, 0, 0],
      origin: [30, 10, 25],
    });
    expect(findCutAxis({ bodyId: '', plane: 'XY' }, [body])).toBeUndefined();
  });

  it('goes down from the face that is picked on the body', () => {
    const top: FaceRef = {
      bodyId: 'body',
      center: [0, 5, 35],
      count: 6,
      index: 0,
      normal: [0, 0, 1],
    };
    const cut = createCut({ bodyId: 'body', plane: top }, [body]);

    expect(cut).toMatchObject({ height: 8, isFromFace: true });
    expect(findCutAxis(cut, [body])).toEqual({
      length: 30,
      normal: [-0, -0, -1],
      origin: [0, 5, 35],
    });

    // The distance is kept from a face to another one, but not from the bottom
    const lowerTop: FaceRef = { ...top, center: [0, 5, 15] };
    const pick = (height: number, plane: FaceRef | 'XY') =>
      createCut({ bodyId: 'body', plane: lowerTop }, [body], {
        ...createCut({ bodyId: 'body', plane }, [body]),
        height,
      }).height;

    expect(pick(4, top)).toBe(4);
    expect(pick(12, top)).toBe(3);
    expect(pick(4, 'XY')).toBe(3);
  });

  it('cuts inside a thin body', () => {
    const plate = { ...body, vertices: new Float32Array([0, 0, 0, 30, 20, 2]) };

    expect(createCut({ bodyId: 'body', plane: 'XY' }, [plate]).height).toBe(
      1.5,
    );
  });

  it('keeps the height as long as the direction is the same', () => {
    const cut = createCut({ bodyId: 'body', plane: 'XY' }, [body]);
    const lowerCut = { ...cut, height: 12 };

    expect(cut.height).toBe(30);
    expect(
      createCut(
        { bodyId: 'body', plane: { ...left, normal: [0, 0, 1] } },
        [body],
        lowerCut,
      ).height,
    ).toBe(12);
    expect(
      createCut({ bodyId: 'body', plane: 'XZ' }, [body], lowerCut).height,
    ).toBe(15);
  });
});
