import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { BODY_COLORS } from '../../../../../constants';
import { layPart } from './layPart';

describe('layPart', () => {
  const createPart = (...parts: { color: string; size: number[] }[]) =>
    new Group().add(
      ...parts.map(({ color, size: [x, y, z] }) => {
        const mesh = new Mesh(
          new BoxGeometry(x, y, z),
          new MeshStandardMaterial({ color }),
        );
        mesh.position.set(100, 0, -50);
        return mesh;
      }),
    );
  const getReach = (values: Float32Array) =>
    [0, 1, 2].map((axis) =>
      Math.max(...values.filter((_, index) => index % 3 === axis)),
    );

  it('puts a part on its largest side, around the origin', () => {
    const { bodies, size } = layPart(
      createPart({ color: 'white', size: [7, 3, 24] }),
    );

    expect(size).toEqual([24, 7, 3]);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].look.color).toBe(BODY_COLORS[0]);
    expect(bodies[0].body.triangles).toHaveLength(36);
    // The 12 edges
    expect(bodies[0].body.lines).toHaveLength(12 * 6);

    for (const values of [bodies[0].body.vertices, bodies[0].body.lines]) {
      getReach(values).forEach((reach, axis) =>
        expect(reach).toBeCloseTo([12, 3.5, 1.5][axis]),
      );
    }
  });

  it('keeps the faces outside', () => {
    const [{ body }] = layPart(
      createPart({ color: 'white', size: [7, 3, 24] }),
    ).bodies;

    for (let index = 0; index < body.vertices.length; index += 3) {
      const out = [0, 1, 2].map(
        (axis) => body.vertices[index + axis] * body.normals[index + axis],
      );
      expect(Math.max(...out)).toBeGreaterThan(0);
    }
  });

  it('has a body for each color', () => {
    const { bodies } = layPart(
      createPart(
        { color: '#008000', size: [80, 50, 1] },
        { color: '#cccccc', size: [10, 10, 5] },
        { color: '#008000', size: [20, 10, 2] },
      ),
    );

    expect(bodies).toHaveLength(2);
    expect(bodies[0].look.color).toBe('#008000');
  });

  it('gives the size and the usual color to a round part, that the triangles make smaller', () => {
    const { bodies, size } = layPart(
      createPart({ color: 'teal', size: [21.9866, 2.54, 0.45] }),
    );

    expect(size).toEqual([22, 2.54, 0.45]);
    expect(bodies[0].look.color).toBe(BODY_COLORS[0]);
  });
});
