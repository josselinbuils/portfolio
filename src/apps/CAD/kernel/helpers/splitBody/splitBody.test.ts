import {
  draw,
  type Face,
  makeBaseBox,
  makeCylinder,
  measureDistanceBetween,
  measureVolume,
  setOC,
  type Shape3D,
} from 'replicad';
import initOpenCascade from 'replicad-opencascadejs';
import { beforeAll, describe, expect, it } from 'vitest';

import { type Plane } from '../../../types/Model';
import { hollowBody } from '../hollowBody/hollowBody';
import { combineShapes, isValid } from '../runBoolean';
import { splitBody, type SplitOptions } from './splitBody';

describe('splitBody', () => {
  const [length, width, height] = [60, 40, 30];
  const cut = 22;
  const gap = 0.2;
  const lip = 4;
  const slantedPlane: Plane = { normal: [0.6, 0, 0.8], origin: [0, 0, 15] };
  const createBox = () => makeBaseBox(length, width, height);
  const createRoundedBox = () =>
    createBox().fillet(8, (edges) => edges.inDirection('Z'));
  /** Wider at the bottom, like a mould. */
  const createSlopes = () =>
    draw([0, 0])
      .lineTo([60, 0])
      .lineTo([50, 30])
      .lineTo([10, 30])
      .close()
      .sketchOnPlane('XZ')
      .extrude(40)
      .asShape3D();
  const hollow = (
    body: Shape3D,
    thickness: number,
    isOpen: (face: Face) => boolean = () => false,
  ) =>
    hollowBody(
      body,
      new Set(body.faces.filter(isOpen).map(({ hashCode }) => hashCode)),
      thickness,
    );
  const split = (body: Shape3D, options: Partial<SplitOptions> = {}) =>
    splitBody(body, {
      gap,
      join: 'lip',
      lip,
      pin: 5,
      plane: { normal: [0, 0, 1], origin: [0, 0, cut] },
      ...options,
    });
  /** What is between two heights. */
  const getLayer = (body: Shape3D, from: number, to: number) =>
    combineShapes(
      body,
      makeBaseBox(200, 200, to - from).translate(0, 0, from),
      'intersect',
      { simplify: false },
    );
  const getShared = (a: Shape3D, b: Shape3D) =>
    measureVolume(combineShapes(a, b, 'intersect', { simplify: false }));

  beforeAll(async () => {
    setOC(await initOpenCascade({ print: () => {} }));
  });

  it('shares the walls between the box and the lip', () => {
    const [box, lid] = split(hollow(createBox(), 3));

    expect(measureVolume(box)).toBeCloseTo(
      60 * 40 * 22 - 54 * 34 * 19 - (57 * 37 - 54 * 34) * 4,
      3,
    );
    expect(measureVolume(lid)).toBeCloseTo(
      60 * 40 * 8 - 54 * 34 * 5 + (56.6 * 36.6 - 54 * 34) * 3.8,
      3,
    );
  });

  it.each<[string, () => Shape3D]>([
    ['a box', () => hollow(createBox(), 3)],
    ['a box with rounded edges', () => hollow(createRoundedBox(), 2)],
    ['a cylinder', () => hollow(makeCylinder(20, height), 2)],
    ['slanted walls', () => hollow(createSlopes(), 3)],
    [
      'walls of different thickness',
      () => createBox().cut(makeBaseBox(54, 30, 24).translate(0, 2, 3)),
    ],
    [
      'a window in a wall',
      () =>
        hollow(createBox(), 3).cut(
          makeBaseBox(10, 20, 10).translate(0, 20, cut - 5),
        ),
    ],
    [
      'posts for screws',
      () => {
        const post = makeCylinder(4, height - 2, [22, 12, 1]);
        const wallPost = makeCylinder(4, height - 2, [-25, 0, 1]);

        return hollow(createBox(), 3)
          .fuse(post)
          .fuse(wallPost)
          .cut(makeCylinder(1.5, height, [22, 12, 0]))
          .cut(makeCylinder(1.5, height, [-25, 0, 0]));
      },
    ],
    [
      'a post that ends beside the lip',
      () => hollow(createBox(), 3).fuse(makeCylinder(4, cut - 3, [10, 5, 1])),
    ],
    ['a full body', createBox],
    [
      'a hollow that is open on one side',
      () => hollow(createBox(), 2, (face) => face.center.y > 19.9),
    ],
    [
      'a rib that ends beside the lip',
      () =>
        hollow(createBox(), 3, (face) => face.center.y > 19.9)
          .cut(makeBaseBox(200, 30, height).translate(0, 20, 0))
          .fuse(makeBaseBox(2, 12, cut - 3).translate(5, -12, 2)),
    ],
    [
      'a hook, whose inside hardly sees the outside',
      () =>
        draw([-30, -20])
          .hLineTo(30)
          .vLineTo(20)
          .hLineTo(23)
          .vLineTo(-6)
          .hLineTo(-27)
          .vLineTo(6)
          .hLineTo(15)
          .vLineTo(20)
          .hLineTo(-30)
          .close()
          .sketchOnPlane('XY')
          .extrude(height)
          .asShape3D()
          .fillet(2, (edges) => edges.inDirection('Z')),
    ],
  ])('leaves a gap around the lip of %s', (_, create) => {
    const body = create();
    const [box, lid, ...others] = split(body);
    const [boxSide, lidSide] = [box, lid].map((part) =>
      getLayer(part, cut - 2.5, cut - 1.5),
    );

    expect(others).toEqual([]);
    [box, lid].forEach((part) => {
      expect(isValid(part)).toBe(true);
      expect(part.solids).toHaveLength(1);
    });
    expect(getShared(box, lid)).toBeCloseTo(0, 6);
    expect(measureDistanceBetween(boxSide, lidSide)).toBeCloseTo(gap, 4);
    expect(lid.boundingBox.bounds[0][2]).toBeCloseTo(cut - lip + gap, 3);
    // Nothing goes out of the body, and only the gap is lost
    expect(measureVolume(box) + measureVolume(lid)).toBeLessThan(
      measureVolume(body),
    );
    expect(getShared(box, body) + getShared(lid, body)).toBeCloseTo(
      measureVolume(box) + measureVolume(lid),
      3,
    );
    // The outsides meet
    expect(measureDistanceBetween(getLayer(lid, cut, height), box)).toBeCloseTo(
      0,
      6,
    );
  });

  it('cuts in any direction', () => {
    const [box, lid] = split(hollow(createBox(), 3), {
      lip: 2,
      plane: slantedPlane,
    });

    expect(getShared(box, lid)).toBeCloseTo(0, 6);
    expect(isValid(box) && isValid(lid)).toBe(true);
  });

  it('only cuts the body without a lip', () => {
    const body = hollow(createBox(), 1);
    const [box, lid] = split(body, { join: 'none' });

    expect(measureVolume(box)).toBeCloseTo(60 * 40 * 22 - 58 * 38 * 21, 3);
    expect(measureVolume(box) + measureVolume(lid)).toBeCloseTo(
      measureVolume(body),
      3,
    );
  });

  it('makes pins, and their holes in both parts', () => {
    const body = createBox();
    const [box, lid, ...pins] = split(body, {
      join: 'pins',
      plane: { normal: [0, 0, 1], origin: [0, 0, 15] },
    });

    expect(pins).toHaveLength(2);
    pins.forEach((pin) => {
      expect(measureVolume(pin)).toBeCloseTo(Math.PI * 2.5 ** 2 * 15, 3);
      [box, lid].forEach((part) => {
        expect(getShared(pin, part)).toBeCloseTo(0, 6);
        expect(measureDistanceBetween(pin, part)).toBeCloseTo(gap, 4);
      });
    });
    expect(measureDistanceBetween(pins[0], pins[1])).toBeGreaterThan(20);
    expect(measureVolume(body) - measureVolume(box)).toBeCloseTo(
      60 * 40 * 15 + 2 * Math.PI * 2.7 ** 2 * 7.7,
      3,
    );
  });

  it.each<[string, () => Shape3D, Partial<SplitOptions>]>([
    [
      'The wall is 1.0 mm thick there. A lip needs at least 1.2 mm.',
      () => hollow(createBox(), 1),
      {},
    ],
    [
      'The walls lean too much for this lip. Make it shorter.',
      () => hollow(createBox(), 3),
      { lip: 8, plane: slantedPlane },
    ],
    [
      'The wall is 1.5 mm thick there. A lip needs at least 1.6 mm.',
      () => makeBaseBox(length, 1.5, height),
      {},
    ],
    [
      'The lip goes into the floor of the box. Make it shorter, or cut higher.',
      () => hollow(createBox(), 3),
      { plane: { normal: [0, 0, 1], origin: [0, 0, 5] } },
    ],
    [
      'There is no room for pins of 5 mm there. Try 2.1 mm.',
      () => hollow(createBox(), 5),
      { join: 'pins', plane: { normal: [0, 0, 1], origin: [0, 0, 15] } },
    ],
  ])('says: %s', (message, create, options) => {
    expect(() => split(create(), options)).toThrow(message);
  });
});
