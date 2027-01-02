import { Vector3 } from 'three';

import { type VehicleNode } from '../../createGlb';
import { type NamedBody } from '../../createRaceNodes';
import { type Point } from '../../rider/fields';
import { createProbe, cutBody, moveBody } from '../bodies';
import { LabelSheet } from '../LabelSheet';
import { BLACK, WOOD } from './colors';
import { createCeiling, HEADER_START } from './createCeiling';
import { createDashboard } from './createDashboard';
import { createDoors, DOOR_TOP } from './createDoors';
import { createMirror } from './createMirror';
import { createScreens } from './createScreens';
import { createSeats } from './createSeats';
import { createStalks } from './createStalks';
import { createSteeringWheel } from './createSteeringWheel';
import { interpolate } from './interpolate';

/** Of the trim of the front doors, in the project. */
const DOOR_EDGE: [nose: number, up: number, x: number][] = [
  [700, 950, 703],
  [600, 969, 698],
  [500, 982, 696.4],
  [400, 996, 695],
  [350, 1001, 694.5],
  [300, 1006, 692],
  [250, 1010, 695.5],
  [200, 1011, 699.8],
  [150, 1012, 695.5],
  [100, DOOR_TOP, 690.5],
  [-310, DOOR_TOP, 686.5],
];
/** Where the trim of the pillars stops, on the one of the doors. */
const PILLAR_BOTTOM = 1037;

/** What is made by code in the cabin of the Honda e, over the bodies of its project. */
export const HONDA = {
  createNodes(bodies: NamedBody[]): VehicleNode[] {
    const labels = new LabelSheet();
    const lining = createProbe(
      bodies,
      /^(headlining|pillar trim (left|right))$/i,
    );
    const mirror = createMirror(labels);
    const top = createProbe(bodies, /^dashboard top$/i);
    const screens = createScreens(top, labels);
    const body = [
      ...createCeiling(lining, labels),
      ...mirror.parts,
      ...screens.parts,
      ...createDashboard(createProbe(bodies, /^dashboard$/i), top, labels),
      ...createDoors(createProbe(bodies, /^front door top left$/i), labels),
      ...createStalks(labels),
      ...createSeats(
        createProbe(bodies, /^seat (back|cushion) left$/i),
        createProbe(bodies, /^bench (back|roll|cushion)/i),
        createProbe(bodies, /^pillar trim left$/i),
        labels,
      ),
    ];

    return [
      {
        name: 'body',
        parts: [...body, labels.getPart()],
        position: new Vector3(),
      },
      ...screens.nodes,
      createSteeringWheel(),
      mirror.node,
    ];
  },

  prepare(bodies: NamedBody[]): NamedBody[] {
    return bodies.map((body) => {
      const { look, name } = body;

      if (/^(headlining|pillar trim (left|right))$/i.test(name)) {
        return cutBody(
          cutBody(body, (_x, _up, nose) => HEADER_START - nose),
          (_x, up) => up - PILLAR_BOTTOM,
        );
      }
      if (/^front door top/i.test(name)) {
        return moveBody(body, raiseDoor);
      }
      // No paint shows when the doors are closed
      if (/^((front|rear) door( sheet)?|rear wing) (left|right)$/i.test(name)) {
        return { ...body, look: { ...look, color: BLACK } };
      }
      if (/^(shelf|console top)/i.test(name)) {
        return { ...body, look: { ...look, color: WOOD } };
      }
      return body;
    });
  },

  replaced:
    /^(button strip.*|camera (picture|screen) .+|console divider|dashboard (blank.*|end .+)|hazard .+|hdmi .+|heating (display|keys|knob.*|light|mark.*)|instruments.*|map|menu.*|middle screen.*|mirror( foot| screen| switch)?|park button.*|right screen.*|robot.*|screen panel|sockets.*|airbag|belt (guide|left|right|tongue).*|bench belt (left|right)|cushion (line|seam) .+|front door (armrest|bezel|lock|pull|seam|tweeter) .+|mat tag .+|seat back (line|seam) .+|stalk .+|steering wheel.*|sun visor .+|usb .+|vent .+|volume .+|wheel (buttons|emblem|heating button|keys|roller).*)$/i,
};

/** The edge of the trim is lower at the front in the project, and not straight. */
function raiseDoor(...[x, up, nose]: Point): Point {
  const [edgeUp, edgeX] = ([1, 2] as const).map((axis) =>
    interpolate(
      DOOR_EDGE.map((row): [number, number] => [row[0], row[axis]]),
      nose,
    ),
  );
  const ratio = Math.max((up - 900) / (edgeUp - 900), 0);

  return [
    x + Math.sign(x) * (688 - edgeX) * ratio,
    up + (DOOR_TOP - edgeUp) * ratio,
    nose,
  ];
}
