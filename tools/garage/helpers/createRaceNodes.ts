import { Box3, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { type ShownBody } from '@/apps/CAD/components/Viewport/helpers/Scene3D';

import { bakeLight, createDirections } from './bakeLight';
import { type VehicleNode } from './createGlb';
import { createParts, FROM_CAD, type Part } from './createParts';
import { type MaterialColors } from './materials';
import { removeHiddenTriangles } from './removeHiddenTriangles';
import { createRider } from './rider/createRider';

export type NamedBody = ShownBody & { name: string };

/** In millimetres, what goes past the sides of the tyres. */
const AXLE_MARGIN = new Vector3(40, 0, 0);
/** Nobody rides with it. */
const SIDE_STAND = /side stand/i;
/** In millimetres. */
const SIZE_MIN = 14;

/** The glass of the lamps would hide them. */
const DARK_GLASS = /flyscreen|windscreen|window/i;
const TURNING =
  /\bcap\b|abs ring|button|disc|emblem|\bhub\b|\bnut\b|\brim\b|spoke|sprocket|tyre|valve/i;
const TYRE = /^tyre | tyre$/i;

/** In metres, all around: nobody looks from below. */
const EYES = createDirections(100)
  .filter(({ y }) => y > -0.12)
  .map((direction) => direction.multiplyScalar(100));

/** Only what can be seen from outside, with the wheels and the head of the rider apart. */
export function createRaceNodes(
  id: string,
  bodies: NamedBody[],
  materialColors: MaterialColors,
  floor: Float32Array,
): VehicleNode[] {
  const chassis = { hub: new Vector3(), name: 'body' };
  const wheels = bodies
    .filter(({ name }) => TYRE.test(name))
    .map((tyre) => {
      const box = getBox(tyre);

      return {
        box: box.clone().expandByVector(AXLE_MARGIN),
        hub: box.getCenter(new Vector3()).applyMatrix4(FROM_CAD),
        name: /front/i.test(tyre.name) ? 'wheel front' : 'wheel rear',
      };
    });
  const groups = Map.groupBy(
    bodies.filter(
      (body) =>
        getBox(body).getSize(new Vector3()).length() >= SIZE_MIN &&
        !SIDE_STAND.test(body.name) &&
        (body.look.material !== 'glass' || DARK_GLASS.test(body.name)),
    ),
    (body) => {
      const center = getBox(body).getCenter(new Vector3());

      return (
        (TURNING.test(body.name) &&
          wheels.find(({ box }) => box.containsPoint(center))) ||
        chassis
      );
    },
  );
  const nodes = [...groups].map(([{ hub, name }, group]) => ({
    name,
    parts: createParts(group, materialColors, {
      errorMax: 4,
      errorRatio: 0.02,
      glass: 'darkGlass',
      normalWeight: 0.6,
    }),
    position: hub,
  }));
  const rider = createRider(id);

  if (rider) {
    const body = nodes.find(({ name }) => name === chassis.name)!;

    body.parts = mergeParts([...body.parts, ...rider.body]);
    nodes.push(rider.head);
  }
  const parts = nodes.flatMap((node) => node.parts);

  removeHiddenTriangles(parts, EYES);
  bakeLight(parts, floor);

  return nodes;
}

export function getBox({ body }: ShownBody): Box3 {
  return new Box3().setFromArray(body.vertices);
}

/** With a single part for each material. */
function mergeParts(parts: Part[]): Part[] {
  return [...Map.groupBy(parts, ({ material }) => material)].map(
    ([material, group]) => ({
      geometry: mergeGeometries(group.map(({ geometry }) => geometry)),
      material,
    }),
  );
}
