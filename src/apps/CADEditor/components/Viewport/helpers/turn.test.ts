import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { type Point3 } from '../../../types/Feature';
import { turn } from './turn';

describe('turn', () => {
  const X: Point3 = [1, 0, 0];
  const Y: Point3 = [0, 1, 0];
  const Z: Point3 = [0, 0, 1];

  /** In the order of the kernel. */
  const rotate = (point: Point3, angles: Point3): number[] =>
    [X, Y, Z]
      .reduce(
        (vector, axis, index) =>
          vector.applyAxisAngle(
            new Vector3(...axis),
            (angles[index] * Math.PI) / 180,
          ),
        new Vector3(...point),
      )
      .toArray();

  it('changes a single angle as long as the others are zero', () => {
    expect(turn([0, 0, 0], X, -30)).toEqual([-30, 0, 0]);
    expect(turn([0, 80, 0], Y, 45)).toEqual([0, 125, 0]);
    expect(turn([0, 0, 170], Z, 20)).toEqual([0, 0, 190]);
  });

  it('turns around the axes of the world, whatever the current angles', () => {
    const angles: Point3 = [20, 90, -50];
    const point: Point3 = [1, 2, 3];

    for (const axis of [X, Y, Z]) {
      const expected = new Vector3(...(rotate(point, angles) as Point3))
        .applyAxisAngle(new Vector3(...axis), Math.PI / 3)
        .toArray();

      rotate(point, turn(angles, axis, 60)).forEach((value, index) =>
        expect(value).toBeCloseTo(expected[index], 4),
      );
    }
  });
});
