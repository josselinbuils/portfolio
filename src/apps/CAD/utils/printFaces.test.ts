import { describe, expect, it } from 'vitest';

import { type FeatureOf, type Point3 } from '../types/Feature';
import { type Body } from '../types/Model';
import { findLowestFace, getPrintDirection } from './printFaces';

describe('printFaces', () => {
  const DOWN: Point3 = [0, 0, -1];

  /** Only what is read: a flat face at each height, all turned down. */
  const createBody = (heights: number[]): Body => ({
    edges: [],
    faces: heights.map((height, index) => ({
      center: [0, 0, height],
      count: 3,
      edges: [],
      hashCode: index,
      normal: DOWN,
      start: 3 * index,
    })),
    id: 'box',
    lines: new Float32Array(),
    normals: new Float32Array(),
    triangles: new Uint32Array(),
    vertices: new Float32Array(heights.flatMap((height) => [0, 0, height])),
  });

  it('finds the face that touches the bed', () => {
    expect(findLowestFace(createBody([5, 0]), DOWN)).toBe(1);
    expect(findLowestFace(createBody([5, 0]), [0, 0, 1])).toBeUndefined();
  });

  it('forgets a side that no longer exists', () => {
    const box = {
      id: 'box',
      printFaces: {
        box: {
          bodyId: 'box',
          center: [0, 0, 0],
          count: 2,
          index: 1,
          normal: DOWN,
        },
      },
      type: 'box',
    } as unknown as FeatureOf<'box'>;

    expect(getPrintDirection([box], createBody([5, 0]))).toBe(DOWN);
    // The other faces have changed, or this one
    expect(getPrintDirection([box], createBody([0, 4, 5]))).toBe(DOWN);
    expect(getPrintDirection([box], createBody([3, 4, 5]))).toBeUndefined();
    expect(getPrintDirection([], createBody([5, 0]))).toBeUndefined();
  });
});
