import { makeBaseBox, makeCylinder, setOC, type Shape3D } from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type FeatureOf } from '../../../types/Feature';
import { type Body } from '../../../types/Model';
import { placeThread } from '../../../utils/threads';
import { getClosedMesh } from '../closedMesh/getClosedMesh';
import { getCylinder } from '../getCylinder';
import { getVolume } from '../getVolume';
import { meshShape } from '../meshShape';
import { combineShapes, isValid } from '../runBoolean';
import { cutThread } from './cutThread';

describe('cutThread', () => {
  const settings: FeatureOf<'thread'> = {
    id: 'thread',
    isFlipped: false,
    isLeftHanded: false,
    isWhole: true,
    length: 10,
    name: 'Thread',
    pitch: 1,
    play: 0.4,
    type: 'thread',
  };

  /** Clicks the face of a cylinder. */
  function place(
    body: Shape3D,
    radius: number,
  ): FeatureOf<'thread'> | undefined {
    const bodies: Body[] = [{ ...meshShape(body), id: 'body' }];
    const index = body.faces.findIndex(
      (face) => getCylinder(face)?.radius === radius,
    );
    return placeThread(
      settings,
      { bodyId: 'body', index, kind: 'face' },
      bodies,
    );
  }

  const thread = (
    body: Shape3D,
    radius: number,
    changes: Partial<FeatureOf<'thread'>> = {},
  ) => cutThread(body, { ...place(body, radius)!, ...changes });

  const createNut = (radius = 6) =>
    makeCylinder(radius, 5).cut(makeCylinder(3, 5));

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => undefined }));
  });

  it.each([
    [6, 1, 0.3],
    [6.2, 1, 0.3],
    [20, 2.5, 0.4],
    [40, 3, 0.4],
  ])('proposes the sizes of a thread of %s mm', (diameter, pitch, play) => {
    expect(place(makeCylinder(diameter / 2, 10), diameter / 2)).toMatchObject({
      length: 10,
      pitch,
      play,
    });
  });

  it('leaves out the rounded edges', () => {
    const box = makeBaseBox(20, 20, 10).fillet(3, (edges) =>
      edges.inDirection('Z'),
    );
    expect(place(box, 3)).toBeUndefined();
  });

  it('cuts a thread in a cylinder made of two faces', () => {
    const [left, right] = [-5, 5].map((x) =>
      makeCylinder(3, 10).cut(makeBaseBox(10, 10, 10).translate([x, 0, 0])),
    );
    const cylinder = combineShapes(left, right, 'join', { simplify: false });
    const screw = thread(cylinder, 3);

    expect(cylinder.faces).toHaveLength(6);
    expect(isValid(screw)).toBe(true);
    expect(screw.solids).toHaveLength(1);
    expect(getVolume(screw)).toBeCloseTo(
      getVolume(thread(makeCylinder(3, 10), 3)),
      2,
    );
  });

  it('starts from the free end', () => {
    const head = makeCylinder(5, 4, [0, 0, 10]);
    const screw = thread(makeCylinder(3, 10).fuse(head), 3);
    const [lowEnd, highEnd] = [0, 9.8].map((z) =>
      getVolume(
        combineShapes(screw, makeCylinder(3, 0.2, [0, 0, z]), 'intersect', {
          simplify: false,
        }),
      ),
    );

    expect(lowEnd).toBeLessThan(0.85 * highEnd);
  });

  it.each([
    ['from end to end', {}],
    ['left-handed', { isLeftHanded: true }],
    ['on a part of the cylinder', { isWhole: false, length: 6 }],
    ['from the other end', { isFlipped: true, isWhole: false, length: 6 }],
  ])('cuts a thread %s', (_, changes) => {
    const cylinder = makeCylinder(3, 10);
    const screw = thread(cylinder, 3, changes);
    const [min, max] = screw.boundingBox.bounds;

    expect(isValid(screw)).toBe(true);
    expect(screw.solids).toHaveLength(1);
    expect(max[0] - min[0]).toBeCloseTo(6, 1);
    expect(getVolume(screw)).toBeLessThan(0.95 * getVolume(cylinder));
    expect(getVolume(screw)).toBeGreaterThan(0.7 * getVolume(cylinder));
  });

  it.each([
    ['open at both ends', createNut],
    ['closed', () => createNut().fuse(makeCylinder(6, 1, [0, 0, -1]))],
  ])('adds a thread in a hole %s', (_, create) => {
    const body = create();
    const nut = thread(body, 3);

    expect(isValid(nut)).toBe(true);
    expect(nut.solids).toHaveLength(1);
    expect(getVolume(nut)).toBeGreaterThan(getVolume(body));
  });

  it('makes parts that are exported closed', () => {
    const parts = [thread(makeCylinder(3, 10), 3), thread(createNut(), 3)];
    const options = { angularTolerance: 0.1, tolerance: 0.01 };

    expect(parts.map((part) => getClosedMesh(part, options).isExact)).toEqual([
      true,
      true,
    ]);
  });

  it('tells why a thread cannot be made', () => {
    expect(() => thread(createNut(3.2), 3)).toThrow('too thin');
    expect(() => thread(makeCylinder(3, 5), 3, { pitch: 3 })).toThrow(
      'too short',
    );
    expect(() => thread(makeCylinder(3, 50), 3, { pitch: 8 })).toThrow(
      'too thin',
    );
  });
});
