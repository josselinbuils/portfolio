import { Edge, getOC, setOC } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildEdge } from './buildEdge';
import { createSurface } from './surface';

describe('buildEdge', () => {
  const AXIS = new Vector3(0, 0, 1);
  const ORIGIN = new Vector3();

  const createVertex = ({ x, y, z }: Vector3) => {
    const oc = getOC();
    return new oc.BRepBuilderAPI_MakeVertex(new oc.gp_Pnt(x, y, z)).Vertex();
  };

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('ends an arc exactly at its vertices, even when they are not on the surface', () => {
    const points = [1.00005, 1, 1, 0.99998].map((radius, index) =>
      new Vector3(radius, 0, 0).applyAxisAngle(AXIS, index / 2),
    );
    const [start, end] = [points[0], points[3]];
    const edge = new Edge(
      buildEdge(
        {
          points,
          surfaces: [
            createSurface('plane', ORIGIN, AXIS),
            createSurface('cylinder', ORIGIN, AXIS, { radius: 1 }),
          ],
        },
        [createVertex(start), createVertex(end)],
        1e-3,
      ),
    );

    expect(edge.geomType).toBe('CIRCLE');
    expect(
      new Vector3(...edge.startPoint.toTuple()).distanceTo(start),
    ).toBeLessThan(1e-9);
    expect(
      new Vector3(...edge.endPoint.toTuple()).distanceTo(end),
    ).toBeLessThan(1e-9);
  });
});
