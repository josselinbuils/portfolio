import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { type Body, type Model } from '../types/Model';
import { decodeModel, encodeModel } from './modelFile';

describe('modelFile', () => {
  /** A triangle and a square, with a line that goes out of them. */
  function createBody(id: string, size: number): Body {
    const normal = [1 / Math.sqrt(2), 0, -1 / Math.sqrt(2)];

    return {
      edges: [
        { center: [size, 0, 0], count: 2, hashCode: 2147483647, start: 0 },
      ],
      faces: [
        { center: [1, 2, 3], count: 3, edges: [0], hashCode: 12, start: 0 },
        { center: [4, 5, 6], count: 6, edges: [], hashCode: 34, start: 3 },
      ],
      id,
      lines: new Float32Array([-size, 0, 0, 3 * size, 0, 0]),
      normals: new Float32Array([0, 1, 2, 3, 4, 5, 6].flatMap(() => normal)),
      triangles: new Uint32Array([2, 0, 1, 6, 4, 3, 6, 5, 4]),
      vertices: new Float32Array(
        [
          [0, 0, 0],
          [1, 0, 0],
          [0, 1, 1],
          [0, 0, 2],
          [1, 0, 2],
          [1, 1, 2],
          [0, 1, 2],
        ]
          .flat()
          .map((value) => value * size),
      ),
    };
  }

  /** Each one from its lowest corner, as the files change their order. */
  function getTriangles({
    faces,
    lines,
    triangles,
    vertices,
  }: Body): string[][] {
    const corners = Array.from(triangles, (vertex) =>
      Array.from(vertices.slice(vertex * 3, vertex * 3 + 3), (value) =>
        Math.round((value / lines[3]) * 1000),
      ).join(),
    );
    return faces.map(({ count, start }) =>
      Array.from({ length: count / 3 }, (_, index) => {
        const position = start + index * 3;
        const [a, b, c] = corners.slice(position, position + 3);
        return [
          `${a} ${b} ${c}`,
          `${b} ${c} ${a}`,
          `${c} ${a} ${b}`,
        ].toSorted()[0];
      }).toSorted(),
    );
  }

  function createModel(bodies: Body[]): Model {
    return {
      bodies,
      errors: { fillet: 'Too large' },
      importedLabels: {},
      movedSketches: {},
      sketchPlanes: { sketch: { normal: [0, 0, 1], origin: [0, 0, 5] } },
    };
  }

  async function read(blob: Blob): Promise<ArrayBuffer> {
    return new Uint8Array(gunzipSync(await blob.arrayBuffer())).buffer;
  }

  it('gives back the same model, whatever the sizes of its bodies', async () => {
    const model = createModel([
      createBody('small', 0.5),
      createBody('b', 4000),
    ]);
    const decoded = await decodeModel(await read(await encodeModel(model)));

    expect({ ...decoded, bodies: [] }).toEqual({ ...model, bodies: [] });
    expect(decoded!.bodies).toHaveLength(2);

    decoded!.bodies.forEach((body, index) => {
      const { edges, faces, id, lines, normals } = model.bodies[index];
      expect(body).toMatchObject({ edges, faces, id });
      expect(getTriangles(body)).toEqual(getTriangles(model.bodies[index]));

      for (const [values, expectedValues, tolerance] of [
        [body.lines, lines, lines[3] / 20_000],
        [body.normals, normals, 0.003],
      ] as const) {
        expect(values).toHaveLength(expectedValues.length);
        values.forEach((value, position) =>
          expect(Math.abs(value - expectedValues[position])).toBeLessThan(
            tolerance,
          ),
        );
      }
    });
  });

  it('accepts bodies without any edge, and no body at all', async () => {
    const sphere = {
      ...createBody('sphere', 1),
      edges: [],
      lines: new Float32Array(),
    };
    for (const bodies of [[sphere], []]) {
      const file = await read(await encodeModel(createModel(bodies)));
      expect((await decodeModel(file))?.bodies).toHaveLength(bodies.length);
    }
  });

  it('ignores the files of another format', async () => {
    const header = Buffer.from('{"format":0}');
    const file = Buffer.concat([Buffer.from([0, 0, 0, header.length]), header]);

    expect(
      await decodeModel(await read(new Blob([gzipSync(file)]))),
    ).toBeUndefined();
  });
});
