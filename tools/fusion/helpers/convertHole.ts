import { type Point3, type SketchShape } from '@/apps/CADEditor/types/Feature';
import { add, cross, dot, worldToPlane } from '@/apps/CADEditor/utils/plane';

import {
  type FusionFace,
  type FusionParameter,
  type FusionStepOf,
} from '../types/FusionTimeline';
import { convertResult } from './addSolids';
import { type Conversion } from './Conversion';
import { getOffsetFrom, tidyPoint, toLength, toPoint } from './geometry';
import { locatePlane } from './locatePlane';

type HoleStep = FusionStepOf<'HoleFeature'>;

/** Distance along the hole, and distance from its axis. */
type SectionPoint = [number, number];

const BASE_NORMALS: Point3[] = [
  [0, 0, 1],
  [0, 1, 0],
  [1, 0, 0],
];
/** How far a section goes beyond a body. */
const MARGIN = 1;

/**
 * CADEditor has no holes: they are cuts by circles, or by the section of the
 * hole turned around its axis when it has a cone.
 */
export async function convertHole(
  conversion: Conversion,
  step: HoleStep,
): Promise<void> {
  const { inputs } = step;
  const positions = getPositions(step);
  const reach = Math.max(
    ...positions.map((position) => getReach(step, position)),
  );
  const depth = getDepth(step, reach);

  if (inputs.holeTapType !== 'SimpleHoleTapType') {
    conversion.addNote(step, 'its thread is left out');
  }
  if (depth < reach || inputs.countersinkDiameter) {
    const section = getSection(step, depth, reach);

    await conversion.tryEach(
      step,
      positions.map(
        (position) => () => cutSection(conversion, step, position, section),
      ),
    );
    return;
  }
  const { counterboreDepth, counterboreDiameter, holeDiameter } = inputs;

  await conversion.tryEach(step, [
    () => cutCircles(conversion, step, positions, toLength(holeDiameter)),
    ...(counterboreDiameter
      ? [
          () =>
            cutCircles(
              conversion,
              step,
              positions,
              toLength(counterboreDiameter),
              toLength(counterboreDepth),
            ),
        ]
      : []),
  ]);
}

/** Goes through the body by default. */
async function cutCircles(
  conversion: Conversion,
  step: HoleStep,
  positions: Point3[],
  diameter: number,
  depth?: number,
): Promise<void> {
  const { direction } = step.inputs;
  const { support, ...plane } = locatePlane(
    conversion,
    direction,
    positions[0],
    getSupportFace(conversion, step),
  );
  const side = Math.sign(dot(support.normal, direction));
  const sketchId = await conversion.add({
    ...plane,
    shapes: positions.map((position): SketchShape => {
      const [x, y] = tidyPoint(worldToPlane(support, position));

      return { diameter, type: 'circle', x, y };
    }),
    type: 'sketch',
  });

  await conversion.add({
    ...convertResult(conversion, toCut(step)),
    distance: side * (depth ?? MARGIN),
    sketchId,
    throughAll: depth === undefined,
    type: 'extrude',
  });
}

/** Turns half of the section around the axis of the hole. */
async function cutSection(
  conversion: Conversion,
  step: HoleStep,
  position: Point3,
  section: SectionPoint[],
): Promise<void> {
  const { direction } = step.inputs;
  const normal = BASE_NORMALS.find(
    (candidate) => Math.abs(dot(candidate, direction)) < 1e-6,
  );

  if (!normal) {
    throw new Error('a slanted hole with a cone is not converted');
  }
  const side = cross(normal, direction);
  const { support, ...plane } = locatePlane(conversion, normal, position);
  const points = section.map(([depth, radius]) =>
    tidyPoint(
      worldToPlane(support, add(add(position, direction, depth), side, radius)),
    ),
  );
  const sketchId = await conversion.add({
    ...plane,
    shapes: [{ points, type: 'polyline' }],
    type: 'sketch',
  });

  await conversion.add({
    ...convertResult(conversion, toCut(step)),
    angle: 360,
    // The side that closes it
    axis: { index: points.length - 1, kind: 'edge', shape: 0 },
    sketchId,
    type: 'revolve',
  });
}

/** Of the part that has the diameter of the hole. */
function getDepth(
  { inputs: { extentDefinition } }: HoleStep,
  reach: number,
): number {
  switch (extentDefinition.type) {
    case 'AllExtentDefinition':
      return reach + MARGIN;
    case 'DistanceExtentDefinition':
      return Math.min(toLength(extentDefinition.distance), reach + MARGIN);
    default:
      throw new Error(`${extentDefinition.type} is not converted`);
  }
}

function getPositions({ inputs }: HoleStep): Point3[] {
  const { sketchPoints = [] } = inputs.holePositionDefinition ?? {};

  return (
    sketchPoints.length > 1
      ? sketchPoints.map(({ geometry }) => geometry)
      : [inputs.position]
  ).map(toPoint);
}

/** Distance from a position to the end of the bodies, along the hole. */
function getReach(
  { inputs: { direction, participantBodies } }: HoleStep,
  position: Point3,
): number {
  return Math.max(
    ...participantBodies.flatMap(({ boundingBox: { max, min } }) => {
      const farthest = direction.map((value, axis) =>
        value > 0 ? max[axis] : min[axis],
      ) as Point3;

      return getOffsetFrom(toPoint(farthest), position, direction);
    }),
  );
}

/** From the top of the hole to its bottom, both of them being on its axis. */
function getSection(
  { inputs }: HoleStep,
  depth: number,
  reach: number,
): SectionPoint[] {
  const radius = toLength(inputs.holeDiameter) / 2;
  const getConeHeight = (angle: FusionParameter | null, width: number) =>
    angle ? width / Math.tan(angle.value / 2) : 0;
  const wideDiameter = inputs.countersinkDiameter ?? inputs.counterboreDiameter;
  const wideRadius = toLength(wideDiameter) / 2;
  const tipHeight = getConeHeight(inputs.tipAngle, radius);

  return [
    [0, 0],
    ...(wideDiameter
      ? ([
          [0, wideRadius],
          ...(inputs.counterboreDiameter
            ? [[toLength(inputs.counterboreDepth), wideRadius]]
            : []),
          [
            inputs.counterboreDiameter
              ? toLength(inputs.counterboreDepth)
              : getConeHeight(inputs.countersinkAngle, wideRadius - radius),
            radius,
          ],
        ] as SectionPoint[])
      : [[0, radius] as SectionPoint]),
    [depth, radius],
    [depth < reach ? depth + tipHeight : depth, 0],
  ];
}

/** Face that the points of the hole were drawn on. */
function getSupportFace(
  { timeline }: Conversion,
  { inputs: { holePositionDefinition } }: HoleStep,
): FusionFace | undefined {
  const { sketchPoint, sketchPoints } = holePositionDefinition ?? {};
  const point = sketchPoint ?? sketchPoints?.at(0);
  const step = point && timeline[point.sketch.index];
  const plane =
    step?.type === 'Sketch' ? step.sketch.referencePlane : undefined;

  return plane?.type === 'BRepFace' ? plane : undefined;
}

/** As if it was an extrusion. */
function toCut({ bodies, inputs: { participantBodies } }: HoleStep) {
  return {
    bodies,
    inputs: { operation: 'CutFeatureOperation', participantBodies },
  };
}
