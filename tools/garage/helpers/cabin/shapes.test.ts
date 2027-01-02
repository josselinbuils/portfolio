import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import {
  createOutline,
  createPlate,
  createProfile,
  createRectangle,
  createSection,
  getFacing,
  getPlacement,
} from './shapes';

describe('shapes', () => {
  it('gives the distance to an outline, negative inside', () => {
    const getDistance = createProfile(createRectangle(20, 10));

    expect(getDistance(0, 0)).toBeCloseTo(-5);
    expect(getDistance(13, 9)).toBeCloseTo(5);
  });

  it('gives the points of an outline once', () => {
    expect(createSection(createOutline(createRectangle(4, 2)), 1)).toEqual([
      [-2, -1],
      [2, -1],
      [2, 1],
      [-2, 1],
    ]);
  });

  it('puts the back of a plate at 0, with round edges inside its outline', () => {
    const plate = createPlate(createOutline(createRectangle(20, 10)), 3);
    plate.computeBoundingBox();
    const { max, min } = plate.boundingBox!;

    expect(min.toArray()).toEqual([-10, -5, 0]);
    expect(max.toArray()).toEqual([10, 5, 3]);
  });

  it('faces the driver, who is at the rear and above', () => {
    const out = new Vector3(0, 0, 1).transformDirection(
      getFacing([0, 0, 0], 30),
    );

    expect(out.x).toBeCloseTo(0);
    expect(out.y).toBeCloseTo(0.5);
    expect(out.z).toBeCloseTo(-Math.cos(Math.PI / 6));
  });

  it('puts a shape along a normal', () => {
    const place = getPlacement(new Vector3(1, 2, 3), new Vector3(1, 0, 0));
    const point = new Vector3(0, 1, 5).applyMatrix4(place);

    expect(point.x).toBeCloseTo(6);
    expect(point.y).toBeCloseTo(3);
    expect(point.z).toBeCloseTo(3);
  });
});
