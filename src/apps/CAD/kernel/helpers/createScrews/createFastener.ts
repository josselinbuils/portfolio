import {
  basicFaceExtrusion,
  makePolygon,
  makeSphere,
  revolution,
  type Shape3D,
  Vector,
} from 'replicad';

import {
  type Point2,
  type Point3,
  type ScrewHead,
  type ThreadSize,
} from '../../../types/Feature';
import {
  type FastenerPart,
  FASTENERS,
  getHeadSizes,
} from '../../../utils/fasteners';
import { runBoolean } from '../runBoolean';

/** Width of a countersunk head to the one it would have with a sharp edge. */
const COUNTERSUNK_RATIO = 0.92;
/** Between two parts, as the kernel gets the ones that share a face wrong. */
const GAP = 0.01;
/** Depth of the sockets to the diameter of the screw. */
const SOCKET_RATIOS = { button: 0.33, cap: 0.5, countersunk: 0.36 };
/** Width of the flat top of a button head to the one of the head. */
const TOP_RATIO = 0.5;

/**
 * Goes up from the origin, with a flat side across the X axis. A screw starts
 * from under its head, or from the top of a countersunk one.
 */
export function createFastener(part: FastenerPart): Shape3D {
  const { kind, thread } = part;
  const { diameter, insert, nut, washer } = FASTENERS[thread];
  const radius = diameter / 2;
  const edge = 0.1 * diameter;

  switch (kind) {
    case 'insert': {
      const { length } = insert;
      const inside = radius + GAP;
      const outside = part.width / 2 - GAP;
      const groove = outside - 0.3 * (outside - inside);

      return turn([
        [inside, 0],
        [outside, 0],
        [outside, 0.4 * length],
        [groove, 0.45 * length],
        [groove, 0.55 * length],
        [outside, 0.6 * length],
        [outside, length],
        [inside, length],
      ]);
    }
    case 'nut': {
      const { height, width } = nut;
      const hole = turn([
        [0, 0],
        [radius + edge, 0],
        [radius + GAP, edge],
        [radius + GAP, height - edge],
        [radius + edge, height],
        [0, height],
      ]);

      return runBoolean(createHexagon(width, 0, height, true), hole, 'cut');
    }
    case 'screw': {
      const { head, length } = part;
      // Under the socket
      const start =
        head === 'countersunk' ? getHeadSizes(thread, head)!.height : 0;
      const shank = turn([
        [0, start],
        [radius, start],
        [radius, length - edge],
        [radius - edge, length],
        [0, length],
      ]);

      return runBoolean(createHead(thread, head), shank, 'join');
    }
    case 'washer':
      return turn([
        [washer.hole / 2, 0],
        [washer.width / 2, 0],
        [washer.width / 2, washer.height],
        [washer.hole / 2, washer.height],
      ]);
  }
}

function createHead(thread: ThreadSize, head: ScrewHead): Shape3D {
  const { diameter, keys } = FASTENERS[thread];
  const { height, width } = getHeadSizes(thread, head)!;

  if (head === 'hex') {
    return createHexagon(width, -height, 0, false);
  }
  const top = head === 'countersunk' ? 0 : -height;
  const depth = SOCKET_RATIOS[head] * diameter;

  return runBoolean(
    createRoundHead(head, height, width, diameter),
    createPrism(keys[head]!, top, top + depth),
    'cut',
  );
}

/** Its corners are turned at its start, and also at its end for a nut. */
function createHexagon(
  width: number,
  start: number,
  end: number,
  isNut: boolean,
): Shape3D {
  const corner = width / Math.sqrt(3);
  const flat = 0.95 * (width / 2);
  const cut = (corner - flat) * Math.tan(Math.PI / 6);

  return runBoolean(
    createPrism(width, start, end),
    turn([
      [0, start],
      [flat, start],
      [corner, start + cut],
      ...(isNut
        ? ([
            [corner, end - cut],
            [flat, end],
          ] satisfies Point2[])
        : ([[corner, end]] satisfies Point2[])),
      [0, end],
    ]),
    'intersect',
  );
}

function createPrism(width: number, start: number, end: number): Shape3D {
  const corners = Array.from({ length: 6 }, (_, index): Point3 => {
    const angle = ((2 * index + 1) * Math.PI) / 6;
    const reach = width / Math.sqrt(3);

    return [reach * Math.cos(angle), reach * Math.sin(angle), start];
  });
  return basicFaceExtrusion(
    makePolygon(corners),
    new Vector([0, 0, end - start]),
  );
}

function createRoundHead(
  head: Exclude<ScrewHead, 'hex'>,
  height: number,
  width: number,
  diameter: number,
): Shape3D {
  const radius = width / 2;

  if (head === 'countersunk') {
    const side = COUNTERSUNK_RATIO * radius;

    return turn([
      [0, 0],
      [side, 0],
      [side, radius - side],
      [diameter / 2, height],
      [0, height],
    ]);
  }
  const edge = head === 'cap' ? 0.1 * diameter : 0;
  const cylinder = turn([
    [0, -height],
    [radius - edge, -height],
    ...(edge > 0 ? ([[radius, edge - height]] satisfies Point2[]) : []),
    [radius, 0],
    [0, 0],
  ]);

  if (head === 'cap') {
    return cylinder;
  }
  // The dome goes through the edge of the head and through the one of its top
  const center =
    ((TOP_RATIO * radius) ** 2 + height ** 2 - radius ** 2) / (2 * height);

  return runBoolean(
    cylinder,
    makeSphere(Math.hypot(radius, center)).translate(0, 0, -center),
    'intersect',
  );
}

/** From the distances to the Z axis and the heights of the corners. */
function turn(corners: Point2[]): Shape3D {
  return revolution(
    makePolygon(corners.map(([distance, height]) => [distance, 0, height])),
    [0, 0, 0],
    [0, 0, 1],
  );
}
