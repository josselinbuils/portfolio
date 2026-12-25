import { makeBaseBox, makeCylinder, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type MeasuredItem } from '../../types/Measure';
import { type MeshGroup } from '../../types/Model';
import { measure } from './measure';
import { meshShape } from './meshShape';

describe('measure', () => {
  let body: Shape3D;

  const measureItems = (...items: MeasuredItem[]) =>
    measure(new Map([['body', body]]), items);
  const find = (
    kind: 'edge' | 'face',
    isMatching: (x: number, y: number, z: number, count: number) => boolean,
  ): MeasuredItem => {
    const { edges, faces } = meshShape(body);
    const groups: MeshGroup[] = kind === 'edge' ? edges : faces;

    return {
      bodyId: 'body',
      index: groups.findIndex(({ center: [x, y, z], count }) =>
        isMatching(Math.round(x), Math.round(y), Math.round(z), count),
      ),
      kind,
    };
  };

  // A plate of 60 × 40 × 10 with two holes of 5 and 3 in radius, 30 apart
  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
    body = makeBaseBox(60, 40, 10)
      .cut(makeCylinder(5, 10, [-15, 0, 0]))
      .cut(makeCylinder(3, 10, [15, 0, 0]));
  });

  const isHoleEdge =
    (side: number) => (x: number, _y: number, z: number, count: number) =>
      count > 2 && z === 10 && Math.sign(x) === side;

  it('measures one item', () => {
    const edge = measureItems(
      find('edge', (x, y, z) => x === 0 && y === 20 && z === 10),
    );
    const hole = measureItems(find('edge', isHoleEdge(-1)));
    const { area, size, volume } = measureItems({
      bodyId: 'body',
      kind: 'body',
    });

    expect(edge.length).toBeCloseTo(60);
    expect(hole.radius).toBeCloseTo(5);
    expect(hole.length).toBeCloseTo(10 * Math.PI);
    expect(volume).toBeCloseTo(24000 - 340 * Math.PI);
    expect(area).toBeCloseTo(6800 + 92 * Math.PI);
    size!.forEach((value, axis) =>
      expect(value).toBeCloseTo([60, 40, 10][axis], 1),
    );
  });

  it('measures between two holes', () => {
    const { distances } = measureItems(
      find('edge', isHoleEdge(-1)),
      find('edge', isHoleEdge(1)),
    );

    expect(distances.map(({ kind }) => kind)).toEqual(['axes', 'shortest']);
    expect(distances[0].value).toBeCloseTo(30);
    expect(distances[1].value).toBeCloseTo(22);
  });

  it('measures from the axis of a hole', () => {
    const { distances } = measureItems(
      find('edge', (x, y, z) => x === 0 && y === 20 && z === 10),
      find('edge', isHoleEdge(1)),
    );

    expect(distances[0].kind).toBe('axis');
    expect(distances[0].value).toBeCloseTo(20);
  });

  it('measures between faces and corners', () => {
    const right = find('face', (x) => x === 30);
    const left = find('face', (x) => x === -30);
    const back = find('face', (_x, y) => y === 20);
    const corner: MeasuredItem = { kind: 'point', point: [30, 20, 10] };

    expect(measureItems(left, right).distances[0].value).toBeCloseTo(60);
    expect(measureItems(left, right).angle).toBeCloseTo(0);
    expect(measureItems(left, back).angle).toBeCloseTo(90);
    expect(measureItems(left, corner).distances[0]).toMatchObject({
      to: [30, 20, 10],
    });
  });

  it('ignores what no longer exists', () => {
    expect(measureItems({ bodyId: 'body', index: 999, kind: 'edge' })).toEqual({
      distances: [],
    });
  });
});
