import { BoxGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { type NamedBody } from '../createRaceNodes';
import { createProbe, cutBody, moveBody } from './bodies';

describe('bodies', () => {
  /** In the axes of the CAD app: 20 mm wide, 40 mm long and 60 mm high. */
  const box = createBox();

  it('should cut a body along a plane', () => {
    const { body } = cutBody(box, (_x, up) => 10 - up);
    const heights = body.vertices.filter((_, index) => index % 3 === 2);

    expect(Math.max(...heights)).toBeCloseTo(10);
    expect(Math.min(...heights)).toBeCloseTo(-30);
    expect(body.normals).toHaveLength(body.vertices.length);
  });

  it('should find the surfaces of a body', () => {
    const probe = createProbe([box], /^box$/);
    const hit = probe([0, 0, 100], [0, 0, -1])!;

    expect(hit.point[2]).toBeCloseTo(20);
    expect(hit.normal.z).toBeCloseTo(1);
    expect(probe([50, 0, 100], [0, 0, -1])).toBeUndefined();
  });

  it('should move the points of a body', () => {
    const { body } = moveBody(box, (x, up, nose) => [x + 1, up + 2, nose + 3]);

    box.body.vertices.forEach((value, index) =>
      expect(body.vertices[index]).toBeCloseTo(value + [1, -3, 2][index % 3]),
    );
  });

  function createBox(): NamedBody {
    const { attributes, index } = new BoxGeometry(20, 40, 60);

    return {
      body: {
        edges: [],
        faces: [],
        id: 'box',
        lines: new Float32Array(),
        normals: Float32Array.from(attributes.normal.array),
        triangles: Uint32Array.from(index!.array),
        vertices: Float32Array.from(attributes.position.array),
      },
      index: 0,
      look: { color: '#fff', material: 'plastic' },
      name: 'box',
    };
  }
});
