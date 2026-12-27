import { makeVertex, measureArea, measureDistanceBetween } from 'replicad';

import {
  type Point2,
  type Point3,
  type SketchShape,
} from '@/apps/CADEditor/types/Feature';
import { type Plane } from '@/apps/CADEditor/types/Model';
import {
  add,
  dot,
  normalise,
  subtract,
  worldToPlane,
} from '@/apps/CADEditor/utils/plane';
import { createConstraints } from '@/apps/CADEditor/utils/sketchConstraints';

import {
  type FusionBody,
  type FusionFace,
  type FusionStepOf,
} from '../types/FusionTimeline';
import { compareBodies } from './compareBodies';
import { type Conversion } from './Conversion';
import {
  getOffsetFrom,
  isParallel,
  tidyPoint,
  toArea,
  toPoint,
} from './geometry';
import { locatePlane } from './locatePlane';

type ExtrudeStep = FusionStepOf<'ExtrudeFeature'>;

type Segment = [Point2, Point2];

const AXES: Point3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
/** How far an edge can be from the one of Fusion. */
const DISTANCE_MAX = 0.02;
/** Relative, on what the cut removes. */
const GAP_MAX = 1e-3;
/** Around the body, in millimetres. */
const MARGIN = 10;
/** Each of them is tried in all the directions of the body. */
const MAX_FACES = 3;

/**
 * Fusion can lose the profile of a cut and keep its result. A face that a later
 * step uses then shows the edges that the cut left: its profile is drawn again
 * from them, and only kept when it removes as much as in Fusion.
 */
export async function convertLostCut(
  conversion: Conversion,
  step: ExtrudeStep,
): Promise<void> {
  const { extentOne, operation, participantBodies } = step.inputs;
  const [before] = participantBodies;
  const after = step.bodies?.find(
    ({ name }) => name === participantBodies.at(0)?.name,
  );

  if (
    operation === 'CutFeatureOperation' &&
    extentOne.type === 'ThroughAllExtentDefinition' &&
    participantBodies.length === 1 &&
    after
  ) {
    const directions = getDirections(conversion, after.name);

    for (const edges of findNewEdges(conversion, step, after.name)) {
      for (const direction of directions) {
        try {
          await conversion.tryAll(() =>
            cutAlong(conversion, direction, edges, before, after),
          );
          conversion.addNote(
            step,
            'its profile is lost in Fusion, it was drawn again from the edges it left and removes as much',
          );
          return;
        } catch {
          // Not in this direction
        }
      }
    }
  }
  throw new Error('its profile is lost in Fusion');
}

/** Keeps what is on the same side of a line as a point. */
function clip(outline: Point2[], [start, end]: Segment, inside: Point2) {
  const getSide = ([x, y]: Point2) =>
    (end[0] - start[0]) * (y - start[1]) - (end[1] - start[1]) * (x - start[0]);
  const direction = Math.sign(getSide(inside));

  return outline.flatMap((point, index): Point2[] => {
    const next = outline[(index + 1) % outline.length];
    const [side, nextSide] = [point, next].map(
      (corner) => direction * getSide(corner),
    );
    const ratio = side / (side - nextSide);

    return [
      ...(side >= 0 ? [point] : []),
      ...(side * nextSide < 0
        ? [
            [0, 1].map(
              (axis) => point[axis] + ratio * (next[axis] - point[axis]),
            ) as Point2,
          ]
        : []),
    ];
  });
}

/** Throws when the result is not the one of Fusion. */
async function cutAlong(
  conversion: Conversion,
  direction: Point3,
  edges: [Point3, Point3][],
  before: FusionBody,
  after: FusionBody,
): Promise<void> {
  const { id, shape } = conversion.getBody(after.name);
  const corners = getCorners(shape.boundingBox.bounds);
  const [highest] = corners.toSorted(
    (a, b) => dot(b, direction) - dot(a, direction),
  );
  const { offset, plane, support } = locatePlane(
    conversion,
    direction,
    add(highest, direction, MARGIN),
  );
  const outline = drawOutline(corners, edges, support);
  const shapes = outline.map((point, index): SketchShape => ({
    points: [point, outline[(index + 1) % outline.length]],
    type: 'line',
  }));
  const [volumeGap, areaGap] = getGaps(conversion, before);
  const sketchId = await conversion.add({
    constraints: shapes.flatMap((_, index) =>
      createConstraints(
        'coincident',
        [
          { index: 1, kind: 'point', shape: index },
          { index: 0, kind: 'point', shape: (index + 1) % shapes.length },
        ],
        shapes,
      ),
    ),
    offset,
    plane,
    shapes,
    type: 'sketch',
  });
  await conversion.add({
    distance:
      MARGIN *
      Math.sign(getOffsetFrom(highest, support.origin, support.normal)),
    operation: 'cut',
    profiles: [0],
    sketchId,
    targetId: id,
    throughAll: true,
    type: 'extrude',
  });
  const [newVolumeGap, newAreaGap] = getGaps(conversion, after);

  if (
    Math.abs(newVolumeGap - volumeGap) >
      GAP_MAX * Math.abs(before.volume - after.volume) ||
    Math.abs(newAreaGap - areaGap) >
      GAP_MAX * toArea(Math.abs(before.area - after.area))
  ) {
    throw new Error('it does not remove as much as in Fusion');
  }
}

/** The walls of the cut go through the edges, and it is open where there are none. */
function drawOutline(
  corners: Point3[],
  edges: [Point3, Point3][],
  support: Plane,
): Point2[] {
  const project = (point: Point3) => worldToPlane(support, point);
  const box = corners.map(project);
  const [[left, right], [bottom, top]] = [0, 1].map((axis) => {
    const values = box.map((point) => point[axis]);
    return [Math.min(...values) - MARGIN, Math.max(...values) + MARGIN];
  });
  const segments = edges.map((edge) => edge.map(project) as Segment);
  const inside = [0, 1].map((axis) =>
    segments
      .flat()
      .reduce((sum, point) => sum + point[axis] / segments.length / 2, 0),
  ) as Point2;

  return segments
    .reduce<Point2[]>(
      (outline, segment) => clip(outline, segment, inside),
      [
        [left, bottom],
        [right, bottom],
        [right, top],
        [left, top],
      ],
    )
    .map(tidyPoint);
}

function findFaces(value: unknown): FusionFace[] {
  if (typeof value !== 'object' || value === null) {
    return [];
  }
  return [
    ...('type' in value && value.type === 'BRepFace'
      ? [value as FusionFace]
      : []),
    ...Object.values(value).flatMap(findFaces),
  ];
}

/** Straight edges that the body does not have yet, by face. */
function findNewEdges(
  conversion: Conversion,
  step: ExtrudeStep,
  bodyName: string,
): Iterable<[Point3, Point3][]> {
  const { edges } = conversion.getBody(bodyName).shape;
  const isNew = ([start, end]: [Point3, Point3]) => {
    const vertex = makeVertex(add(start, subtract(end, start), 0.5));

    return edges.every(
      (edge) => measureDistanceBetween(vertex, edge) > DISTANCE_MAX,
    );
  };
  const faces = new Map(
    findFaces(conversion.timeline.slice(conversion.timeline.indexOf(step) + 1))
      .filter(({ body }) => body.name === bodyName)
      .map((face) => [String([face.centroid, face.area]), face]),
  );

  return faces
    .values()
    .map(({ loops = [] }) =>
      loops
        .flatMap((loop) => loop.edges)
        .flatMap((edge): [Point3, Point3][] =>
          edge.type === 'Line3D'
            ? [[toPoint(edge.startPoint), toPoint(edge.endPoint)]]
            : [],
        )
        .filter(isNew),
    )
    .filter((newEdges) => newEdges.length > 0)
    .take(MAX_FACES);
}

function getCorners([min, max]: [Point3, Point3]): Point3[] {
  return [min[0], max[0]].flatMap((x) =>
    [min[1], max[1]].flatMap((y) =>
      [min[2], max[2]].map((z): Point3 => [x, y, z]),
    ),
  );
}

/** A profile is usually parallel to a base plane or to a face of the body, more often to a large one. */
function getDirections(conversion: Conversion, bodyName: string): Point3[] {
  const faces = conversion
    .getBody(bodyName)
    .shape.faces.filter(({ geomType }) => geomType === 'PLANE')
    .map((face) => ({ area: measureArea(face), normal: face.normalAt() }))
    .sort((first, second) => second.area - first.area);

  return [
    ...AXES,
    ...faces.map(({ normal }) => normalise(normal.toTuple())),
  ].filter(
    (direction, index, directions) =>
      directions.findIndex((other) => isParallel(other, direction)) === index,
  );
}

/** Between the body and the one of Fusion: of the volume and of the area. */
function getGaps(conversion: Conversion, body: FusionBody): [number, number] {
  const [{ gap }] = compareBodies(conversion, [body]);
  const { shape } = conversion.getBody(body.name);

  return [gap, measureArea(shape) - toArea(body.area)];
}
