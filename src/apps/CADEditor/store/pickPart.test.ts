import { describe, expect, it } from 'vitest';

import { type FeatureOf, type Point3 } from '../types/Feature';
import { type Body, type MeshFace } from '../types/Model';
import { pickPart } from './pickPart';

describe('pickPart', () => {
  const createFace = (z: number, normal?: Point3): MeshFace => ({
    center: [0, 0, z],
    count: 6,
    edges: [0],
    hashCode: z,
    normal,
    start: 0,
  });
  /** Two flat faces, a round one, and an edge from (0, 0, 0) to (0, 0, 10). */
  const bodies = ['a', 'b'].map((id): Body => ({
    edges: [{ center: [0, 0, 5], count: 2, hashCode: 1, start: 0 }],
    faces: [
      createFace(0, [0, 0, -1]),
      createFace(10, [0, 0, 1]),
      createFace(5),
    ],
    id,
    lines: new Float32Array([0, 0, 0, 0, 0, 10]),
    normals: new Float32Array(),
    triangles: new Uint32Array(),
    vertices: new Float32Array(),
  }));
  const extrusion: FeatureOf<'extrude'> = {
    distance: -10,
    id: 'extrude',
    name: 'Extrude',
    operation: 'cut',
    sketchId: 'sketch',
    targetId: 'a',
    throughAll: false,
    type: 'extrude',
  };
  const revolution: FeatureOf<'revolve'> = {
    angle: 90,
    id: 'revolve',
    name: 'Revolve',
    operation: 'new',
    sketchId: 'sketch',
    targetId: 'a',
    type: 'revolve',
  };
  const flatFace = { bodyId: 'b', index: 1, kind: 'face' } as const;
  const roundFace = { ...flatFace, index: 2 };
  const edge = { bodyId: 'b', index: 0, kind: 'edge' } as const;

  it('uses a flat face as the profile', () => {
    expect(pickPart(extrusion, flatFace, bodies, false)).toMatchObject({
      distance: 10,
      face: { bodyId: 'b', index: 1 },
      operation: 'join',
      sketchId: '',
      targetId: 'b',
    });
    expect(pickPart(extrusion, roundFace, bodies, false)).toBeUndefined();
  });

  it('stops an extrusion at a face or at a corner', () => {
    const waiting = { ...extrusion, end: { offset: 1 } };

    expect(pickPart(waiting, roundFace, bodies, false)).toMatchObject({
      end: { offset: 1, ref: { index: 2, kind: 'face' } },
      sketchId: 'sketch',
    });
    expect(
      pickPart(waiting, { kind: 'point', point: [0, 0, 10] }, bodies, false),
    ).toMatchObject({
      end: { ref: { bodyId: 'a', end: 'last', index: 0, kind: 'corner' } },
    });
    expect(pickPart(waiting, edge, bodies, false)).toBeUndefined();
  });

  it('gives the second side its own end', () => {
    const otherSide = { distance: 1, end: { offset: 0 }, throughAll: false };

    expect(
      pickPart({ ...extrusion, otherSide }, flatFace, bodies, false),
    ).toMatchObject({
      distance: -10,
      otherSide: { end: { ref: { index: 1 } } },
      sketchId: 'sketch',
    });
  });

  it('starts from a flat face', () => {
    const waiting = {
      ...extrusion,
      start: { from: 'face' as const, offset: 2 },
    };

    expect(pickPart(waiting, flatFace, bodies, false)).toMatchObject({
      sketchId: 'sketch',
      start: { face: { index: 1 }, offset: 2 },
    });
    expect(pickPart(waiting, roundFace, bodies, false)).toBeUndefined();
  });

  it('changes one more body', () => {
    const body = { bodyId: 'b', kind: 'body' } as const;

    expect(pickPart(extrusion, body, bodies, true)).toMatchObject({
      otherTargetIds: ['b'],
      targetId: 'a',
    });
    expect(
      pickPart({ ...extrusion, operation: 'new' }, body, bodies, true),
    ).toBeUndefined();
  });

  it('turns around an edge or a round face', () => {
    expect(pickPart(revolution, edge, bodies, false)).toMatchObject({
      axis: { index: 0, kind: 'edge' },
    });
    expect(pickPart(revolution, roundFace, bodies, false)).toMatchObject({
      axis: { index: 2, kind: 'face' },
    });
    expect(pickPart(revolution, flatFace, bodies, false)).toBeUndefined();
  });

  it('drops the axis of the sketch it leaves', () => {
    const turn = (axis: FeatureOf<'revolve'>['axis']) =>
      pickPart({ ...revolution, axis }, flatFace, bodies, false);
    const line = { index: 0, kind: 'edge', shape: 0 } as const;

    expect(turn('vertical')).toMatchObject({ axis: undefined, sketchId: '' });
    expect(turn(line)).toMatchObject({ axis: undefined });
    expect(turn({ ...line, sketchId: 'other' })).toMatchObject({
      axis: { sketchId: 'other' },
    });
  });
});
