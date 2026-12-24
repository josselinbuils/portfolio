import { describe, expect, it } from 'vitest';

import { M3 } from './Matrix3';
import { M4 } from './Matrix4';
import { V } from './Vector';

describe('Vector', () => {
  it('computes products and norms', () => {
    expect(V(1, 2, 3).dot([4, 5, 6])).toBe(32);
    expect([...V(1, 0, 0).cross([0, 1, 0])]).toEqual([0, 0, 1]);
    expect(V(3, 4, 0).norm()).toBe(5);
    expect(V(0, 0, 0).distance([3, 4, 0])).toBe(5);
  });

  it('mutates itself in place', () => {
    const vector = V(1, 2, 3);

    expect(vector.add([1, 1, 1]).scale(2)).toBe(vector);
    expect([...vector]).toEqual([4, 6, 8]);
    expect([...vector.neg()]).toEqual([-4, -6, -8]);
  });

  it('normalizes and compares with a tolerance', () => {
    expect(V(0, 0, 5).normalize().equals([0, 0, 1])).toBe(true);
    expect(V(0.1 + 0.2, 0, 0).equals([0.3, 0, 0])).toBe(true);
    expect(V(1, 0, 0).angle([0, 1, 0])).toBeCloseTo(Math.PI / 2);
  });

  it('clones without sharing state', () => {
    const vector = V([1, 2, 3]);
    const clone = vector.clone().scale(2);

    expect([...vector]).toEqual([1, 2, 3]);
    expect([...clone]).toEqual([2, 4, 6]);
  });
});

describe('Matrix3', () => {
  const matrix = [
    [2, 0, 1],
    [1, 3, 2],
    [1, 1, 2],
  ];

  it('computes the determinant', () => {
    expect(M3(matrix).det()).toBe(6);
  });

  it('multiplies by a vector', () => {
    expect(M3(matrix).mulVec([1, 2, 3])).toEqual([5, 13, 9]);
  });
});

describe('Matrix4', () => {
  const translation = [
    [1, 0, 0, 5],
    [0, 1, 0, -2],
    [0, 0, 1, 3],
    [0, 0, 0, 1],
  ];

  it('applies a transformation', () => {
    expect(M4(translation).mulVec([1, 1, 1, 1])).toEqual([6, -1, 4, 1]);
  });

  it('inverts a transformation', () => {
    const inverse = M4(translation).inv();
    const point = M4(inverse).mulVec([6, -1, 4, 1]);

    point.forEach((value, index) => {
      expect(value).toBeCloseTo([1, 1, 1, 1][index]);
    });
  });

  it('inverts a rotation holding a rounding error', () => {
    const rotation = [
      [0.6, -0.8, 0, 300],
      [0, 1e-17, -1, -287.5],
      [0.8, 0.6, 1e-17, -40],
      [0, 0, 0, 1],
    ];
    const point = [7.45, -7.85, -287.5, 1];
    const inverse = M4(rotation).inv();

    M4(inverse)
      .mulVec(M4(rotation).mulVec(point))
      .forEach((value, index) => {
        expect(value).toBeCloseTo(point[index]);
      });
  });
});
