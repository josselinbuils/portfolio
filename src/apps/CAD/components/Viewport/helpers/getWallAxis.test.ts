import { describe, expect, it } from 'vitest';

import { type Point3, type SeatRef } from '../../../types/Feature';
import { type Body } from '../../../types/Model';
import { getWallAxis } from './getWallAxis';

describe('getWallAxis', () => {
  const corners: Point3[] = [
    [0, 0, 5],
    [40, 0, 5],
    [40, 20, 5],
    [0, 20, 5],
  ];
  const body: Body = {
    edges: corners.map((_, index) => ({
      center: [0, 0, 0],
      count: 2,
      hashCode: index,
      start: 2 * index,
    })),
    faces: [
      {
        center: [20, 10, 5],
        count: 6,
        edges: [0, 1, 2, 3],
        hashCode: 0,
        normal: [0, 0, 1],
        start: 0,
      },
    ],
    id: 'body',
    lines: new Float32Array(
      corners.flatMap((corner, index) => [
        ...corner,
        ...corners[(index + 1) % 4],
      ]),
    ),
    normals: new Float32Array(),
    triangles: new Uint32Array([0, 1, 2, 0, 2, 3]),
    vertices: new Float32Array(corners.flat()),
  };
  const face: SeatRef = {
    bodyId: 'body',
    center: [20, 10, 5],
    count: 1,
    index: 0,
    kind: 'face',
    normal: [0, 0, 1],
  };

  it('goes from the longest side of an open face to its inside', () => {
    const axis = getWallAxis({ bodyId: 'body', faces: [face] }, [body]);

    expect(axis?.origin).toEqual([8, 0, 5]);
    expect(axis?.normal[1]).toBe(1);
  });

  it('is on the largest face of a closed body', () => {
    expect(getWallAxis({ bodyId: 'body', faces: [] }, [body])).toEqual(
      getWallAxis({ bodyId: 'body', faces: [face] }, [body]),
    );
  });

  it('needs a body', () => {
    expect(getWallAxis({ bodyId: '', faces: [] }, [body])).toBeUndefined();
  });
});
