import { type BufferGeometry, MathUtils, Vector3 } from 'three';

import {
  drawSpeed,
  GROUND,
  SPEED_SCREEN,
} from '@/apps/Garage/components/Race/helpers/drawSpeed';

import { type VehicleNode } from '../../createGlb';
import { type Part } from '../../createParts';
import { type Point } from '../../rider/fields';
import { type Probe } from '../bodies';
import { type LabelSheet } from '../LabelSheet';
import {
  createPictureNode,
  createPicturePart,
  createScreenShape,
} from '../pictures';
import {
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  createSurface,
  getFacing,
  type Spot,
  withTwins,
} from '../shapes';
import { CHARCOAL, PIANO } from './colors';
import { drawChargeScreen, drawNavigationScreen, SCREEN } from './drawScreens';
import { drawSideView } from './drawSideView';

/** In the middle of the glass. */
const PLACE = getFacing([0, 968.5, 545.3], 6);
const GLASS = { height: 132, width: 956 };
/** Of the display of the driver, from the middle of the glass. */
const DISPLAY = { height: 79, width: 210, x: -318.5, y: 9 };

/** From the side of the car to the big glass: the outside of a camera box, then its opening. */
const BOX_EDGES: [outer: Spot, inner: Spot][] = [
  [
    [701, 890],
    [647, 890],
  ],
  [
    [700, 898],
    [647, 905],
  ],
  [
    [688, 921],
    [647, 930],
  ],
  [
    [676, 943],
    [647, 952],
  ],
  [
    [667, 962],
    [647, 972],
  ],
  [
    [663, 980],
    [647, 988],
  ],
  [
    [659.5, 997],
    [646.5, 1000],
  ],
  [
    [657, 1008],
    [645, 1007],
  ],
  [
    [653, 1018],
    [641.5, 1013],
  ],
  [
    [647, 1025.5],
    [636, 1017.5],
  ],
  [
    [639, 1030.5],
    [629, 1020.5],
  ],
  [
    [628, 1033.2],
    [620, 1021.8],
  ],
  [
    [600, 1035.6],
    [596, 1023],
  ],
  [
    [560, 1038],
    [558, 1024.5],
  ],
  [
    [520, 1039.6],
    [520, 1026],
  ],
  [
    [476, 1040.6],
    [476, 1027],
  ],
];

/** All that is lit in front of the driver, and what is around. */
export function createScreens(
  top: Probe,
  labels: LabelSheet,
): { nodes: VehicleNode[]; parts: Part[] } {
  const { height, width } = GLASS;
  const cut = DISPLAY.x;
  const glass = createPlate(
    createOutline(
      [
        [-width / 2, -height / 2],
        [cut - 122, -height / 2],
        [cut - 98, -height / 2 + 22],
        [cut + 98, -height / 2 + 22],
        [cut + 122, -height / 2],
        [width / 2, -height / 2],
        [width / 2, height / 2],
        [-width / 2, height / 2],
      ],
      [10, 15, 15, 15, 15, 10, 10, 10],
    ),
    6,
    1.2,
  )
    .translate(0, 0, -6)
    .applyMatrix4(PLACE);
  const display = document.createElement('canvas');
  Object.assign(display, SPEED_SCREEN);
  drawSpeed(display);

  return {
    nodes: [
      createPictureNode('display', display, PLACE, DISPLAY),
      ...[true, false].map((isLeft) => {
        const side = isLeft ? 1 : -1;
        return createPictureNode(
          isLeft ? 'mirror left' : 'mirror right',
          drawSideView(isLeft),
          getFacing([591 * side, 974, 577], 0, 13.4 * side),
          {
            height: 84,
            radius: isLeft ? [2, 2, 2, 13] : [2, 2, 13, 2],
            width: 113,
          },
        );
      }),
    ],
    parts: [
      createPart('screen', GROUND, glass),
      ...[drawNavigationScreen(), drawChargeScreen()].map((picture, index) =>
        createPicturePart(
          'screen',
          picture,
          createScreenShape(PLACE, {
            ...SCREEN,
            x: -134 + SCREEN.width / 2 + index * (SCREEN.width + 5),
          }),
        ),
      ),
      createPart('softPlastic', CHARCOAL, createLip(top)),
      ...createBoxes(labels),
    ],
  };
}

function createBoxes(labels: LabelSheet): Part[] {
  const shell = createSurface(
    BOX_EDGES.map(([outer, inner]) => {
      const edge = getFront(outer[0]);
      const back = 560 + 30 * MathUtils.clamp((1000 - outer[1]) / 100, 0, 1);
      const center = new Vector3(600, 965, 0);
      const out = new Vector3(outer[0], outer[1], 0).sub(center).normalize();
      const at = ([x, up]: Spot, inset: number, nose: number): Point => [
        x - out.x * inset,
        up - out.y * inset,
        nose,
      ];

      return [
        at(outer, 5, 740),
        at(outer, -0.8, back + 90),
        at(outer, -0.8, edge + 9),
        at(outer, 0.6, edge + 3.5),
        at(outer, 4, edge + 0.5),
        at(outer, 7.5, edge),
        at(inner, -4, edge + 0.8),
        at(inner, -1.2, edge + 2.5),
        at(inner, 0, edge + 6),
        at(inner, 0.6, 548),
        at(inner, 1, 612),
      ];
    }),
  );
  /** Towards the big glass. */
  const cheek = createSurface(
    [890, 960, 1030].map((up) => [
      [474, up, 536],
      [478, up, 538],
      [482, up, 541.5],
      [508, up, 566],
      [538, up, 594.5],
    ]),
  );
  const ledgeEdges: Spot[] = [472, 520, 560, 600, 648].map((x) => [
    x,
    getFront(x) + 5,
  ]);
  const ledge = createSurface(
    ledgeEdges.map(([x, nose]): Point[] => [
      [x, 930.5, 610],
      [x, 930.5, nose + 5],
      [x, 930, nose + 2.4],
      [x, 928.2, nose + 0.8],
      [x, 926, nose],
      [x, 890, nose - 3],
    ]),
  );
  const bezel = createPlate(createOutline(createRectangle(126, 98), 2), 3, 0.5)
    .translate(0, 0, -3.5)
    .applyMatrix4(getFacing([591, 974, 577], 0, 13.4));

  for (const side of [-1, 1]) {
    const mark = getFacing(
      [565 * side, 913, getFront(565) + 3.6],
      4,
      side * 17.5,
    );
    labels.print(mark, [0, 0, 46, 14], (context) => {
      context.globalAlpha = 0.28;
      context.lineWidth = 0.8;
      context.strokeRect(-18, -4.5, 7, 9);
      context.strokeRect(8, -3.5, 10, 7);
      context.fillRect(20, -3.5, 1, 7);
    });
  }

  return [
    createPart('softPlastic', CHARCOAL, ...withTwins(shell, ledge)),
    createPart('softPlastic', '#45474b', ...withTwins(cheek)),
    createPart('gloss', PIANO, ...withTwins(bezel)),
  ];
}

/** Of the top of the dashboard, over the glass. */
function createLip(top: Probe): BufferGeometry {
  return createSurface(
    Array.from({ length: 41 }, (_, index) => {
      const x = MathUtils.lerp(-476, 476, index / 40);
      const up = top([x, 1100, 575], [0, -1, 0])!.point[1];

      return [
        [x, up - 1, 640],
        [x, up + 0.6, 615],
        [x, up + 3, 575],
        [x, up + 3, 552],
        [x, up + 1.6, 544],
        [x, up - 1.5, 539],
        [x, up - 5, 537],
        [x, up - 8, 537.6],
        [x, up - 10, 541],
        [x, up - 10, 560],
      ] as Point[];
    }),
  );
}

/** Towards the nose: the front edge of the boxes, in front of the glass at one end. */
function getFront(x: number): number {
  return MathUtils.lerp(536, 474, MathUtils.smoothstep(x, 430, 690));
}
