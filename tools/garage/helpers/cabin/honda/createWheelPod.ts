import { faArrowTurnUp } from '@fortawesome/free-solid-svg-icons/faArrowTurnUp';
import { faBackwardStep } from '@fortawesome/free-solid-svg-icons/faBackwardStep';
import { faCarSide } from '@fortawesome/free-solid-svg-icons/faCarSide';
import { faForwardStep } from '@fortawesome/free-solid-svg-icons/faForwardStep';
import { faHouse } from '@fortawesome/free-solid-svg-icons/faHouse';
import { faMicrophone } from '@fortawesome/free-solid-svg-icons/faMicrophone';
import { faRoad } from '@fortawesome/free-solid-svg-icons/faRoad';
import { type BufferGeometry, type Matrix4 } from 'three';

import { drawIcon } from '../drawIcon';
import { type LabelSheet } from '../LabelSheet';
import { type Draw } from '../pictures';
import {
  createHole,
  createOutline,
  createPlate,
  createRectangle,
  createSweep,
  createTwin,
  lift,
  type Spot,
} from '../shapes';

/** The keys on a spoke. */
export function createWheelPod(
  isLeft: boolean,
  place: Matrix4,
  labels: LabelSheet,
) {
  /** On the right of the driver. The slope of the top is the one of the spoke. */
  const getTop = (x: number) => 26 - (x - 74.5) * 0.305;
  const outline: Spot[] = [
    [81, -35.5],
    [131, -31.5],
    [142.5, -21],
    [141, getTop(141)],
    [74, getTop(74)],
    [79, 2],
    [81.5, -14],
  ];
  const side = isLeft ? -1 : 1;
  const mirror = (shape: BufferGeometry) =>
    isLeft ? createTwin(shape) : shape;
  const createKey = (corners: Spot[], out: number, radius = 2) =>
    mirror(
      createPlate(createOutline(corners, radius), 3.4, 1, 4).translate(
        0,
        0,
        out - 3.4,
      ),
    );
  const split = isLeft ? 109 : 106;
  const front = lift(place, -5.2);
  const print = (x: number, y: number, size: number, draw: Draw) =>
    labels.print(front, [side * x, y, size, 8], draw);
  const write =
    (text: string): Draw =>
    (context) => {
      context.font = '600 4.4px Arial';
      context.fillText(text, 0, 0);
    };

  if (isLeft) {
    print(124, 4, 18, write('VOL+'));
    print(92, 8, 10, (context) => drawIcon(context, faMicrophone, 0, 0, 7));
    print(127, -8.2, 10, (context) => {
      context.rotate(-Math.PI / 2);
      drawIcon(context, faArrowTurnUp, 0, 0, 5);
    });
    print(91, -8.2, 10, (context) => drawIcon(context, faHouse, 0, 0, 5));
    print(124, -23.5, 18, write('VOL-'));
    print(95.5, -24.5, 22, (context) => {
      drawIcon(context, faBackwardStep, -7, 0, 5);
      drawIcon(context, faForwardStep, 7, 0, 5);
      context.fillRect(-0.4, -2.5, 0.8, 5);
    });
  } else {
    print(90, 8, 14, write('LIM'));
    print(123, 4, 18, write('RES/+'));
    print(91, -8.2, 10, (context) => drawIcon(context, faCarSide, 0, 0, 5));
    print(119, -8.2, 20, write('CANCEL'));
    print(93, -24.5, 20, (context) => {
      drawIcon(context, faRoad, -5, 0, 5.4);
      context.fillRect(0.6, -2.5, 0.8, 5);
      context.lineWidth = 0.9;
      context.beginPath();
      context.arc(6, 0, 2.6, 0, 7);
      context.stroke();
    });
    print(123, -23.5, 18, write('SET/-'));
  }

  return {
    keys: [
      createKey(
        [
          [81.5, 0],
          [split - 0.5, 0],
          [split - 0.5, getTop(split - 0.5) - 2.5],
          [77, getTop(77) - 2.5],
        ],
        -5.6,
      ),
      createKey(
        [
          [split + 0.5, 0],
          [139, 0],
          [138.5, getTop(138.5) - 2.5],
          [split + 0.5, getTop(split + 0.5) - 2.5],
        ],
        -5.6,
      ),
      createKey(
        [
          [83.5, -32.5],
          [split - 0.5, -30.7],
          [split - 0.5, -16],
          [83.5, -16],
        ],
        -5.6,
      ),
      createKey(
        [
          [split + 0.5, -30.6],
          [130, -28.7],
          [139, -20.5],
          [139, -16],
          [split + 0.5, -16],
        ],
        -5.6,
      ),
    ],
    middle: isLeft
      ? [
          createKey(createRectangle(17.5, 14, [91.8, -8]), -5.8, 3),
          createKey(createRectangle(23, 14, [126.5, -8]), -5.8, 3),
          createRoller(-107.8),
        ]
      : [
          createKey(createRectangle(22, 14, [94, -8]), -5.8, 3),
          createKey(createRectangle(32, 14, [122.4, -8]), -5.8, 3),
        ],
    plate: mirror(
      createPlate(
        createOutline(outline, [5, 5, 6, 5, 5, 20, 10]),
        6,
        1.6,
        8,
        3,
      ).translate(0, 0, -13),
    ),
    rim: createPlate(
      createOutline(createRectangle(14.6, 14.6, [-107.8, -8]), 2, [
        createHole(createRectangle(12.8, 12.8, [-107.8, -8]), 1.5),
      ]),
      2.4,
      0.5,
    ).translate(0, 0, -8),
  };
}

/** That one turns with the thumb, with its ribs. */
function createRoller(x: number): BufferGeometry {
  const ribs = 22;
  const section = Array.from({ length: 2 * ribs }, (_, index): Spot => {
    const angle = (index * Math.PI) / ribs;
    const radius = index % 2 ? 6 : 6.7;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  return createSweep(
    [
      [x - 6, -8, -10.4],
      [x + 6, -8, -10.4],
    ],
    section,
    { up: [0, 1, 0] },
  );
}
