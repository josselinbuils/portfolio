import { type BufferGeometry, Vector3 } from 'three';

import {
  drawGear,
  GEAR_SCREEN,
} from '@/apps/Garage/components/Race/helpers/drawGear';

import { type VehicleNode } from '../../createGlb';
import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { createDisc, createPictureNode, createPicturePart } from '../pictures';
import {
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createRing,
  getFacing,
  lift,
} from '../shapes';
import { COLORS } from './colors';
import { drawEngineDial, drawSpeedDial, drawTripDial } from './drawDials';

const LEAN = 15;
/** The largest one is in front of the two others. */
const ENGINE = { at: [360, 815, 88] as Point, radius: 58 };
const SPEED = { at: [254, 808, 94] as Point, radius: 50.5 };
const TRIP = { at: [466, 808, 94] as Point, radius: 50.5 };
/** Of the faces, behind the edge of the rings. */
const DEPTH = 8;

/** The three dials, with their needles at zero. */
export function createDials(): VehicleNode[] {
  const faces = [
    { ...ENGINE, draw: drawEngineDial, material: 'dial', pixels: 768 },
    { ...SPEED, draw: drawSpeedDial, material: 'dial', pixels: 512 },
    { ...TRIP, draw: drawTripDial, material: 'screen', pixels: 512 },
  ] as const;

  return [
    {
      name: 'body',
      parts: [
        ...faces.map(({ at, draw, material, pixels, radius }): Part => {
          const { picture, shape } = createDisc(radius - 4, pixels, draw);
          shape.translate(0, 0, -DEPTH).applyMatrix4(getFacing(at, LEAN));

          return createPicturePart(material, picture, shape);
        }),
        createPart(
          'metal',
          COLORS.chrome,
          ...faces.map(({ at, radius }) => createBezel(at, radius)),
        ),
        createPart(
          'hardPlastic',
          COLORS.black,
          ...faces.map(({ at, radius }) => createCone(at, radius)),
        ),
      ],
      position: new Vector3(),
    },
    createNeedle('engine needle', ENGINE.at, 46),
    createNeedle('speed needle', SPEED.at, 38),
    createGear(),
  ];
}

function createBezel(at: Point, radius: number): BufferGeometry {
  return createRing(
    [
      [radius - 0.2, -16],
      [radius, -1],
      [radius - 0.4, 0.8],
      [radius - 1.3, 1.8],
      [radius - 2.5, 1.7],
      [radius - 3.8, 0.3],
      [radius - 5, -3],
    ],
    96,
  ).applyMatrix4(getFacing(at, LEAN));
}

function createCone(at: Point, radius: number): BufferGeometry {
  return createRing(
    [
      [radius - 4.8, -2.6],
      [radius - 6.4, -DEPTH + 0.2],
    ],
    96,
  ).applyMatrix4(getFacing(at, LEAN));
}

/** What the race draws the gear on, in the window of the engine dial. */
function createGear(): VehicleNode {
  const picture = Object.assign(document.createElement('canvas'), GEAR_SCREEN);
  drawGear(picture, '1');

  return createPictureNode(
    'gear',
    picture,
    lift(getFacing(ENGINE.at, LEAN), -DEPTH),
    { height: 11, width: 13, x: 25, y: -23.5 },
  );
}

/** Straight down, with what it turns around. */
function createNeedle(name: string, at: Point, length: number): VehicleNode {
  const place = getFacing(at, LEAN);
  const needle = createPlate(
    createOutline([
      [-0.55, -length],
      [0.55, -length],
      [1, -8],
      [-1, -8],
    ]),
    1,
    0.3,
  ).translate(0, 0, -DEPTH + 2.6);
  const tail = createPlate(
    createOutline(createRectangle(3, 24, [0, 4]), 1),
    1.2,
    0.4,
  ).translate(0, 0, -DEPTH + 2.2);
  const hub = createRing(
    [
      [9.5, -DEPTH + 0.5],
      [9.5, -DEPTH + 3.4],
      [8.6, -DEPTH + 4.4],
      [0, -DEPTH + 4.8],
    ],
    40,
  );

  return {
    name,
    parts: [
      createPart('stitch', '#f2f1ee', needle.applyMatrix4(place)),
      createPart(
        'hardPlastic',
        COLORS.black,
        tail.applyMatrix4(place),
        hub.applyMatrix4(place),
      ),
    ],
    position: new Vector3(...at).multiplyScalar(0.001),
  };
}
