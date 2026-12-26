import {
  makeBaseBox,
  makeCylinder,
  setOC,
  type Shape3D,
  type SimplePoint,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type FeatureOf, type SeatRef } from '../../types/Feature';
import { type MeshEdge, type MeshFace } from '../../types/Model';
import { createSeatRef } from '../../utils/topologyRefs';
import { assemble } from './assemble';
import { meshShape } from './meshShape';

describe('assemble', () => {
  let bodies: Map<string, Shape3D>;

  const pick = (
    bodyId: string,
    kind: 'edge' | 'face',
    isPicked: (item: MeshEdge | MeshFace) => boolean,
  ): SeatRef => {
    const mesh = meshShape(bodies.get(bodyId)!);
    const index = mesh[kind === 'edge' ? 'edges' : 'faces'].findIndex(isPicked);

    return createSeatRef({ bodyId, index, kind }, [{ ...mesh, id: bodyId }])!;
  };

  const getBounds = (
    from: SeatRef,
    to: SeatRef,
    change: Partial<FeatureOf<'assemble'>> = {},
  ) =>
    assemble(
      bodies,
      {
        angle: 0,
        distance: 0,
        id: 'assemble',
        isFlipped: false,
        name: 'Assemble',
        type: 'assemble',
        ...change,
      },
      from,
      to,
    )(bodies.get(from.bodyId)!).boundingBox.bounds.map((point) =>
      point.map((value) => Math.round(value)),
    );

  const isRound = (item: MeshEdge | MeshFace) =>
    'edges' in item && item.normal === undefined;
  const isTop = (item: MeshEdge | MeshFace) =>
    'normal' in item && item.normal![2] > 0.99;

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));

    const hole: SimplePoint = [10, 0, 0];
    bodies = new Map<string, Shape3D>([
      ['block', makeBaseBox(6, 4, 2).translate(100, 50, 30)],
      // Lies along the X axis
      ['pin', makeCylinder(5, 30, [60, 0, 0], [1, 0, 0])],
      // Its hole is not at its center
      ['plate', makeBaseBox(40, 20, 10).cut(makeCylinder(5, 10, hole))],
    ]);
  });

  it('puts two faces against each other, by their centers', () => {
    const from = pick('block', 'face', isTop);
    const to = pick('plate', 'face', isTop);

    expect(getBounds(from, to)).toEqual([
      [-3, -2, 10],
      [3, 2, 12],
    ]);
    expect(getBounds(from, to, { distance: 5 })).toEqual([
      [-3, -2, 15],
      [3, 2, 17],
    ]);
    expect(getBounds(from, to, { angle: 90 })).toEqual([
      [-2, -3, 10],
      [2, 3, 12],
    ]);
    expect(getBounds(from, to, { isFlipped: true })).toEqual([
      [-3, -2, 8],
      [3, 2, 10],
    ]);
  });

  it('puts a pin in a hole, by their round faces', () => {
    expect(
      getBounds(pick('pin', 'face', isRound), pick('plate', 'face', isRound)),
    ).toEqual([
      [5, -5, -10],
      [15, 5, 20],
    ]);
  });

  it('puts a pin on a hole or in it, by their round edges', () => {
    const from = pick('pin', 'edge', ({ center }) => center[0] > 80);
    const to = pick(
      'plate',
      'edge',
      ({ center: [x, y, z] }) => z > 9 && Math.hypot(x - 10, y) < 6,
    );

    expect(getBounds(from, to)).toEqual([
      [5, -5, 10],
      [15, 5, 40],
    ]);
    expect(getBounds(from, to, { isFlipped: true })).toEqual([
      [5, -5, -20],
      [15, 5, 10],
    ]);
  });

  it('explains what cannot be used', () => {
    const to = pick('plate', 'face', isTop);
    const from = { ...to, bodyId: 'block', center: [9, 9, 9], count: 99 };

    expect(() => getBounds(from as SeatRef, to)).toThrow('no longer exists');
  });

  it('refuses the straight edges', () => {
    expect(
      createSeatRef({ bodyId: 'block', index: 0, kind: 'edge' }, [
        { ...meshShape(bodies.get('block')!), id: 'block' },
      ]),
    ).toBeUndefined();
  });
});
