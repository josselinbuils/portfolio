import type { gp_Ax1, gp_Dir, gp_Pnt } from 'replicad-opencascadejs';

import {
  type AnyShape,
  type Edge,
  type Face,
  getOC,
  makeLine,
  makeVertex,
  measureArea,
  measureLength,
  measureVolume,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../types/Feature';
import {
  type Measure,
  type MeasuredDistance,
  type MeasuredItem,
} from '../../types/Measure';
import { dot } from '../../utils/plane';
import { meshShape } from './meshShape';

/** Longer than any part, for an axis to go through it. */
const AXIS_LENGTH = 1e4;
const TOLERANCE = 1e-6;

type Axis = { center: Point3; direction: Point3 };

type Part = {
  /** Of a circle or of a cylinder. */
  axis?: Axis;
  /** Of a line. */
  direction?: Point3;
  measure: Omit<Measure, 'distances'>;
  /** Of a plane. */
  normal?: Point3;
  shape: AnyShape;
};

/** Measures an item, or what separates two of them. */
export function measure(
  bodies: ReadonlyMap<string, Shape3D>,
  items: MeasuredItem[],
): Measure {
  const [first, second] = items.map((item) => getPart(bodies, item));

  if (!first || !second) {
    return { ...first?.measure, distances: [] };
  }
  return {
    angle: getAngle(first, second),
    distances: [
      ...getDistance(first.shape, second.shape, 'shortest'),
      ...getAxialDistance(first, second),
    ],
  };
}

function add(point: Point3, direction: Point3, distance: number): Point3 {
  return point.map(
    (value, axis) => value + direction[axis] * distance,
  ) as Point3;
}

function getAngle(first: Part, second: Part): number | undefined {
  const a = first.direction ?? first.normal;
  const b = second.direction ?? second.normal;

  if (a && b) {
    const angle = (Math.acos(Math.min(Math.abs(dot(a, b)), 1)) * 180) / Math.PI;

    return Boolean(first.normal) === Boolean(second.normal)
      ? angle
      : 90 - angle;
  }
}

function getAxialDistance(first: Part, second: Part): MeasuredDistance[] {
  if (first.axis && second.axis) {
    const { center, direction } = first.axis;
    const to = second.axis.center;
    const along = dot(subtract(to, center), direction);
    const from = add(center, direction, along);
    const isParallel =
      Math.abs(dot(direction, second.axis.direction)) > 1 - TOLERANCE;
    const value = Math.hypot(...subtract(to, from));

    return isParallel && value > TOLERANCE
      ? [{ from, kind: 'axes', to, value }]
      : [];
  }
  const axis = first.axis ?? second.axis;
  const other = first.axis ? second : first;

  // An axis goes through the planes that are not parallel to it
  if (
    !axis ||
    (other.normal && Math.abs(dot(other.normal, axis.direction)) > TOLERANCE)
  ) {
    return [];
  }
  const { center, direction } = axis;
  const line = makeLine(
    add(center, direction, -AXIS_LENGTH),
    add(center, direction, AXIS_LENGTH),
  );
  return getDistance(line, other.shape, 'axis').filter(
    ({ value }) => value > TOLERANCE,
  );
}

/** Returns nothing when the kernel does not find it. */
function getDistance(
  first: AnyShape,
  second: AnyShape,
  kind: MeasuredDistance['kind'],
): MeasuredDistance[] {
  const extrema = new (getOC().BRepExtrema_DistShapeShape)();
  extrema.LoadS1(first.wrapped);
  extrema.LoadS2(second.wrapped);
  extrema.Perform();

  const distances =
    extrema.NbSolution() > 0
      ? [
          {
            from: toPoint(extrema.PointOnShape1(1)),
            kind,
            to: toPoint(extrema.PointOnShape2(1)),
            value: extrema.Value(),
          },
        ]
      : [];
  extrema.delete();

  return distances;
}

function getEdge(edge: Edge): Part {
  const length = measureLength(edge);

  if (edge.geomType === 'CIRCLE') {
    const adaptor = new (getOC().BRepAdaptor_Curve)(edge.wrapped);
    const circle = adaptor.Circle();
    const axis = circle.Axis();
    const radius = circle.Radius();
    const part = { axis: toAxis(axis), measure: { length, radius } };
    [adaptor, circle, axis].forEach((item) => item.delete());

    return { ...part, shape: edge };
  }
  const direction = subtract(
    edge.endPoint.toTuple(),
    edge.startPoint.toTuple(),
  );
  return {
    direction:
      edge.geomType === 'LINE'
        ? add([0, 0, 0], direction, 1 / Math.hypot(...direction))
        : undefined,
    measure: { length },
    shape: edge,
  };
}

function getFace(face: Face): Part {
  const area = measureArea(face);

  if (face.geomType === 'CYLINDRE') {
    const adaptor = new (getOC().BRepAdaptor_Surface)(face.wrapped);
    const cylinder = adaptor.Cylinder();
    const axis = cylinder.Axis();
    const radius = cylinder.Radius();
    const { center, direction } = toAxis(axis);
    // The origin of the surface can be far from the face
    const along = dot(subtract(face.center.toTuple(), center), direction);
    [adaptor, cylinder, axis].forEach((item) => item.delete());

    return {
      axis: { center: add(center, direction, along), direction },
      measure: { area, radius },
      shape: face,
    };
  }
  return {
    measure: { area },
    normal: face.geomType === 'PLANE' ? face.normalAt().toTuple() : undefined,
    shape: face,
  };
}

/** Returns undefined when the item no longer exists. */
function getPart(
  bodies: ReadonlyMap<string, Shape3D>,
  item: MeasuredItem,
): Part | undefined {
  if (item.kind === 'point') {
    return {
      measure: { position: item.point },
      shape: makeVertex(item.point),
    };
  }
  const body = bodies.get(item.bodyId);

  if (!body) {
    return;
  }
  if (item.kind === 'body') {
    const [min, max] = body.boundingBox.bounds;

    return {
      measure: {
        area: measureArea(body),
        size: subtract(max, min),
        volume: Math.abs(measureVolume(body)),
      },
      shape: body,
    };
  }
  const { edges, faces } = meshShape(body);

  if (item.kind === 'edge') {
    const hashCode = edges.at(item.index)?.hashCode;
    const edge = body.edges.find((other) => other.hashCode === hashCode);

    return edge && getEdge(edge);
  }
  const hashCode = faces.at(item.index)?.hashCode;
  const face = body.faces.find((other) => other.hashCode === hashCode);

  return face && getFace(face);
}

function subtract(a: Point3, b: Point3): Point3 {
  return a.map((value, axis) => value - b[axis]) as Point3;
}

function toAxis(axis: gp_Ax1): Axis {
  return {
    center: toPoint(axis.Location()),
    direction: toPoint(axis.Direction()),
  };
}

function toPoint(point: gp_Dir | gp_Pnt): Point3 {
  const values: Point3 = [point.X(), point.Y(), point.Z()];
  point.delete();

  return values;
}
