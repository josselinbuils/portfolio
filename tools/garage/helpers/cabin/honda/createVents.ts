import { type Part } from '../../createParts';
import { type LabelSheet } from '../LabelSheet';
import {
  createHole,
  createOutline,
  createPart,
  createPlate,
  createRectangle,
  getFacing,
  lift,
  type Spot,
} from '../shapes';
import { BLACK, CHARCOAL, CHROME, PIANO, SATIN } from './colors';

/** Of the air vents: the middle of what shows, and the size of their openings. */
const VENTS = { height: 44, nose: 452, up: 831 };
const VENT_LEFT = { height: 57, width: 87, x: 632, y: 826 };
/** From the left: the middle and the width of all that is between the vents, or is one. */
const BAND = {
  blank: [-391.5, 178],
  hazard: [-112.5, 62],
  vents: [
    [-1.5, 158],
    [-223, 158],
    [-560.5, 158],
  ],
};

export function createVents(labels: LabelSheet): Part[] {
  const { height, nose, up } = VENTS;
  const at = (x: number, y = up) => getFacing([x, y, nose]);
  const vents = [
    ...BAND.vents.map(([x, width]) => ({
      place: at(x),
      vent: createVent(width, height, 0),
    })),
    {
      place: at(VENT_LEFT.x, VENT_LEFT.y),
      vent: createVent(VENT_LEFT.width, VENT_LEFT.height, 0),
    },
  ];
  const get = (...names: (keyof ReturnType<typeof createVent>)[]) =>
    vents.flatMap(({ place, vent }) =>
      names
        .flatMap((name) => vent[name])
        .map((shape) => shape.applyMatrix4(place)),
    );
  const createPanel = ([x, width]: number[]) => ({
    face: createPlate(
      createOutline(createRectangle(width - 1, height - 7)),
      8,
      0.8,
    )
      .translate(0, 0, -9)
      .applyMatrix4(at(x)),
    rims: [-1, 1].map((side) =>
      createPlate(createOutline(createRectangle(width, 2.8)), 6, 0.8)
        .translate(0, side * (height / 2 - 1.4), -6)
        .applyMatrix4(at(x)),
    ),
  });
  const panels = [BAND.hazard, BAND.blank, [-650, 20]].map(createPanel);
  const hazardPlace = at(BAND.hazard[0]);
  const button = createPlate(
    createOutline(createRectangle(36, 21), 2.5),
    9,
    1.3,
    5,
    3,
  )
    .translate(0, 0, -5)
    .applyMatrix4(hazardPlace);
  const frames = [
    {
      place: at(-291),
      size: [744, height] as Spot,
    },
    {
      place: at(VENT_LEFT.x, VENT_LEFT.y),
      size: [VENT_LEFT.width, VENT_LEFT.height] as Spot,
    },
  ].map(({ place, size: [wide, high] }) =>
    createPlate(
      createOutline(createRectangle(wide + 7, high + 7), 12, [
        createHole(createRectangle(wide - 1, high - 1), 9),
      ]),
      5,
      1.5,
      6,
    )
      .translate(0, 0, -2.5)
      .applyMatrix4(place),
  );

  labels.print(
    lift(hazardPlace, 4),
    [0, 0, 20, 18],
    (context) => {
      const draw = (size: number, color: string, width: number) => {
        context.strokeStyle = color;
        context.lineWidth = width;
        context.beginPath();
        context.moveTo(0, -size);
        context.lineTo(0.94 * size, 0.66 * size);
        context.lineTo(-0.94 * size, 0.66 * size);
        context.closePath();
        context.stroke();
      };
      context.translate(0, 1);
      context.lineJoin = 'round';
      draw(7.2, '#d3202b', 1.6);
      draw(3.6, '#e9d9d6', 0.9);
    },
    1.3,
  );

  return [
    createPart('softPlastic', CHARCOAL, ...frames),
    createPart(
      'gloss',
      PIANO,
      ...get('rims'),
      ...panels.flatMap(({ rims }) => rims),
    ),
    createPart('hardPlastic', CHARCOAL, ...get('fins')),
    createPart('hardPlastic', BLACK, ...get('blades', 'dark', 'tab')),
    createPart('chrome', CHROME, ...get('line')),
    createPart('hardPlastic', SATIN, button, ...panels.map(({ face }) => face)),
  ];
}

/** One opening, with three blades in front of its fins, and a tab to turn them. */
function createVent(width: number, height: number, tabShift: number) {
  const depth = 30;
  const step = (height - 6) / 3.2;
  const fins = Math.floor(width / 10);
  const wall = (x: number) =>
    createPlate(createOutline(createRectangle(3, height)), 40, 0.4).translate(
      x,
      0,
      -40,
    );

  return {
    blades: [-1, 0, 1].map((index) =>
      createPlate(
        createOutline(createRectangle(width - 2, depth), 1),
        2.6,
        1.1,
        2,
      )
        .rotateX(-Math.PI / 2 + 0.05)
        .translate(0, index * step - 1.3, -depth / 2 - 1),
    ),
    dark: [
      createPlate(
        createOutline(createRectangle(width, height)),
        1,
        0.2,
      ).translate(0, 0, -42),
      wall(-width / 2),
      wall(width / 2),
    ],
    fins: Array.from({ length: fins }, (_, index) =>
      createPlate(
        createOutline(createRectangle(1.3, height)),
        18,
        0.3,
        1,
        1,
      ).translate(((index + 0.5) / fins - 0.5) * (width - 4), 0, -36),
    ),
    line: createPlate(
      createOutline(createRectangle(41, 9.5), 3, [
        createHole(createRectangle(38.6, 7.1), 2),
      ]),
      1.2,
      0.4,
      5,
    ).translate(tabShift, 0, 5.4),
    rims: [-1, 1].map((side) =>
      createPlate(createOutline(createRectangle(width, 2.8)), 6, 0.8).translate(
        0,
        side * (height / 2 - 1.4),
        -6,
      ),
    ),
    tab: createPlate(
      createOutline(createRectangle(41, 9.5), 3),
      24,
      1.2,
      5,
    ).translate(tabShift, 0, -18),
  };
}
