import { makeBaseBox, makeCylinder, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type BodyMesh } from '../../types/Model';
import { type Move } from './assemble';
import { meshes, meshShape } from './meshShape';
import { moveMesh } from './moveMesh';

describe('moveMesh', () => {
  const move: Move = (shape) =>
    shape
      .clone()
      .rotate(30, [5, 0, 0], [0, 0, 1])
      .rotate(90, [0, 0, 0], [1, 0, 0])
      .translate(10, 20, 30);
  let body: Shape3D;

  const round = (values: ArrayLike<number>) =>
    Array.from(values, (value) => Math.round(value * 1e4) / 1e4 + 0);
  const summarise = ({ edges, faces, lines, normals, vertices }: BodyMesh) => ({
    edges: edges.map(({ center, hashCode }) => [round(center), hashCode]),
    faces: faces.map(({ center, edges: sides, hashCode, normal }) => [
      round(center),
      sides,
      hashCode,
      normal && round(normal),
    ]),
    lines: round(lines),
    normals: round(normals),
    vertices: round(vertices),
  });

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
    body = makeBaseBox(40, 40, 40).cut(makeCylinder(5, 40, [8, 4, 0]));
  });

  it.each<[string, Move]>([
    ['moved', move],
    ['scaled', (shape) => move(shape).scale(2, [1, 2, 3])],
  ])('gives the mesh that the %s body would have', (_, change) => {
    const copy = change(body);
    meshShape(body);
    moveMesh(body, copy, change);
    const mesh = meshes.get(copy)!;
    meshes.delete(copy);

    expect(summarise(mesh)).toEqual(summarise(meshShape(copy)));
  });

  it('leaves the bodies that have no mesh yet', () => {
    const other = body.clone();
    const copy = move(other);
    moveMesh(other, copy, move);

    expect(meshes.has(copy)).toBe(false);
  });
});
