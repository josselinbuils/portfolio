import { Box3, type BufferGeometry, Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { createEllipsoid } from './fields';
import { paint, polygonise } from './polygonise';

describe('polygonise', () => {
  const RADIUS = 0.1;
  const ball = polygonise(
    createEllipsoid([0, 0, 0], [RADIUS, RADIUS, RADIUS]),
    new Box3(new Vector3(-0.15, -0.15, -0.15), new Vector3(0.15, 0.15, 0.15)),
    0.01,
  );
  /** Adds up something of the three corners of each triangle. */
  const sumTriangles = (
    { attributes: { position }, index }: BufferGeometry,
    measure: (corners: Vector3[], vertex: number) => number,
  ) => {
    let sum = 0;

    for (let corner = 0; corner < index!.count; corner += 3) {
      const vertices = [0, 1, 2].map((shift) => index!.getX(corner + shift));
      sum += measure(
        vertices.map((vertex) =>
          new Vector3().fromBufferAttribute(position, vertex),
        ),
        vertices[0],
      );
    }
    return sum;
  };
  const getArea = ([a, b, c]: Vector3[]) =>
    b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;

  it('makes a closed surface that looks outwards', () => {
    const volume = sumTriangles(
      ball,
      ([a, b, c]) => a.dot(b.clone().cross(c)) / 6,
    );
    expect(volume / ((4 / 3) * Math.PI * RADIUS ** 3)).toBeCloseTo(1, 1);
  });

  it('puts the vertices on the surface, with its normals', () => {
    const { normal, position } = ball.attributes;

    for (let vertex = 0; vertex < position.count; vertex++) {
      const place = new Vector3().fromBufferAttribute(position, vertex);

      expect(place.length()).toBeCloseTo(RADIUS, 4);
      expect(
        place
          .normalize()
          .dot(new Vector3().fromBufferAttribute(normal, vertex)),
      ).toBeCloseTo(1, 3);
    }
  });

  it('paints a part of it, with a sharp edge', () => {
    const painted = paint(ball, '#ff0000', [
      { color: '#0000ff', field: (_, y) => 0.05 - y },
    ]);
    const blueArea = sumTriangles(painted, (corners, vertex) => {
      const { b } = new Color().fromBufferAttribute(
        painted.attributes.color,
        vertex,
      );
      return b * getArea(corners);
    });

    // A cap of a sphere
    expect(blueArea / (2 * Math.PI * RADIUS * 0.05)).toBeCloseTo(1, 1);
    expect(sumTriangles(painted, getArea)).toBeCloseTo(
      sumTriangles(ball, getArea),
      6,
    );
  });
});
