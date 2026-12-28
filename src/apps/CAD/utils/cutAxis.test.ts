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
