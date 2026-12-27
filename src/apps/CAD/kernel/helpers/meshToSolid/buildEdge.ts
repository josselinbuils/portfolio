import type {
  Geom_Curve,
  TopoDS_Edge,
  TopoDS_Vertex,
} from 'replicad-opencascadejs';

import { getOC, localGC } from 'replicad';
import { Vector3 } from 'three';

import { type Boundary } from './findOutlines';
import {
  createSurface,
  getAngle,
  getAxis,
  getDistance,
  getOrigin,
  getProfilePoint,
  getSweep,
  projectOnSurfaces,
  type Surface,
} from './surface';

const CONFUSION = 1e-7;
/** Between two points of the mesh. */
const MAX_ARC_STEP = 0.8;
const SAMPLES = 8;
const SEGMENT_SAMPLES = 4;

type Curve = {
  /** Largest distance to the surfaces. */
  error: number;
  make: () => TopoDS_Edge;
};

/** Edge between two surfaces, along the points of the mesh that they share. */
export function buildEdge(
  { points, surfaces }: Boundary,
  [start, end]: [TopoDS_Vertex, TopoDS_Vertex],
  tolerance: number,
): TopoDS_Edge {
  const isClosed = points[0] === points.at(-1);
  const curves = [
    ...(isClosed ? [] : [createLine()]),
    ...getArcAxes(surfaces).map(createArc),
  ].filter(({ error }) => error < tolerance);

  return curves.length > 0
    ? curves.reduce((a, b) => (b.error < a.error ? b : a)).make()
    : makeSpline();

  function createArc(axis: Surface): Curve {
    const profile = points.map((point) => getProfilePoint(axis, point));
    const [radius, height] = [0, 1].map(
      (index) => (profile[0][index] + profile.at(-1)![index]) / 2,
    );
    const angles = points.map((point) => getAngle(axis, point));
    const angle = getSweep(angles);
    const direction = getAxis(axis).multiplyScalar(Math.sign(angle));
    const center = getOrigin(axis).addScaledVector(getAxis(axis), height);
    const x = points[0]
      .clone()
      .sub(center)
      .projectOnPlane(getAxis(axis))
      .normalize();
    const getPoint = (ratio: number) =>
      x
        .clone()
        .applyAxisAngle(direction, Math.abs(angle) * ratio)
        .multiplyScalar(radius)
        .add(center);
    const samples = Array.from({ length: SAMPLES }, (_, index) =>
      getPoint((index + 0.5) / SAMPLES),
    );

    // A plane almost tangent to a sphere crosses it on a much smaller circle
    const isNear =
      angle !== 0 &&
      angles
        .slice(1)
        .every(
          (_, index) =>
            Math.abs(getSweep(angles.slice(index, index + 2))) < MAX_ARC_STEP,
        );
    const error = Math.max(
      getError(samples),
      ...profile.map(([r, z]) => Math.hypot(r - radius, z - height)),
    );

    return {
      error: isNear ? error : Infinity,
      make: () =>
        makeEdge((register) => {
          const oc = getOC();
          const createPoint = (point: Vector3) =>
            register(new oc.gp_Pnt(point.x, point.y, point.z));

          if (!isClosed) {
            // Edges that do not end exactly at their vertices may cross there
            const arc = register(
              new oc.GC_MakeArcOfCircle(
                createPoint(points[0]),
                createPoint(getPoint(0.5)),
                createPoint(points.at(-1)!),
              ),
            );
            return register(arc.Value());
          }
          const circle = register(
            new oc.gp_Circ(
              register(
                new oc.gp_Ax2(
                  createPoint(center),
                  register(
                    new oc.gp_Dir(direction.x, direction.y, direction.z),
                  ),
                  register(new oc.gp_Dir(x.x, x.y, x.z)),
                ),
              ),
              radius,
            ),
          );
          const arc = register(
            new oc.GC_MakeArcOfCircle(circle, 0, Math.abs(angle), true),
          );
          return register(arc.Value());
        }, error),
    };
  }

  function createLine(): Curve {
    const from = points[0];
    const to = points.at(-1)!;
    const direction = to.clone().sub(from).normalize();
    const error = Math.max(
      getError(
        Array.from({ length: SAMPLES }, (_, index) =>
          from.clone().lerp(to, (index + 0.5) / SAMPLES),
        ),
      ),
      ...points.map((point) =>
        point.clone().sub(from).projectOnPlane(direction).length(),
      ),
    );
    return {
      error,
      make: () => makeEdge(() => undefined, error),
    };
  }

  function getError(samples: Vector3[]): number {
    return Math.max(
      ...samples.flatMap((sample) =>
        surfaces.map((surface) => Math.abs(getDistance(surface, sample))),
      ),
    );
  }

  function makeEdge(
    createCurve: (
      register: ReturnType<typeof localGC>[0],
    ) => Geom_Curve | undefined,
    error: number,
  ): TopoDS_Edge {
    const { BRepBuilderAPI_MakeEdge, BRepLib } = getOC();
    const [register, free] = localGC();

    // Becomes the tolerance of the edge
    BRepLib.Precision(Math.max(CONFUSION, 2 * error));

    try {
      const curve = createCurve(register);

      return register(
        curve
          ? new BRepBuilderAPI_MakeEdge(
              curve,
              start,
              end,
              curve.FirstParameter(),
              curve.LastParameter(),
            )
          : new BRepBuilderAPI_MakeEdge(start, end),
      ).Edge();
    } finally {
      BRepLib.Precision(CONFUSION);
      free();
    }
  }

  function makeSpline(): TopoDS_Edge {
    const samples = points.slice(1).flatMap((point, index) => {
      const from = points[index];

      return Array.from({ length: SEGMENT_SAMPLES }, (_, step) =>
        step === 0
          ? from
          : projectNear(from.clone().lerp(point, step / SEGMENT_SAMPLES)),
      );
    });

    samples.push(points.at(-1)!);
    const oc = getOC();
    const [register, free] = localGC();

    try {
      const array = register(
        new oc.NCollection_Array1_gp_Pnt(1, samples.length),
      );
      samples.forEach(({ x, y, z }, index) =>
        array.SetValue(index + 1, register(new oc.gp_Pnt(x, y, z))),
      );
      const interpolation = register(
        new oc.GeomAPI_Interpolate(
          register(new oc.NCollection_HArray1_gp_Pnt(array)),
          false,
          CONFUSION,
        ),
      );
      interpolation.Perform();
      const curve = register(interpolation.Curve());
      const length = curve.LastParameter();
      const error = getError(
        Array.from({ length: 2 * samples.length }, (_, index) => {
          const point = register(
            curve.Value((length * index) / (2 * samples.length - 1)),
          );
          return new Vector3(point.X(), point.Y(), point.Z());
        }),
      );
      return makeEdge(() => curve, error);
    } finally {
      free();
    }
  }

  /** Surfaces almost tangent to each other cross far away: the curve then follows a single one. */
  function projectNear(point: Vector3): Vector3 {
    const onEach = surfaces.map((surface) =>
      projectOnSurfaces(point, [surface], tolerance),
    );
    const farthest = onEach.reduce((a, b) =>
      b.distanceTo(point) > a.distanceTo(point) ? b : a,
    );
    const onAll = projectOnSurfaces(point, surfaces, tolerance);

    return onAll.distanceTo(point) < 3 * farthest.distanceTo(point) + tolerance
      ? onAll
      : farthest;
  }
}

/** Axes around which the intersection of the surfaces can be a circle. */
function getArcAxes(surfaces: Surface[]): Surface[] {
  return surfaces.flatMap((surface, index) => {
    if (surface.kind !== 'sphere') {
      return surface.kind === 'plane' ? [] : [surface];
    }
    const center = getOrigin(surface);

    return surfaces
      .toSpliced(index, 1)
      .map((other) =>
        createSurface(
          'sphere',
          center,
          other.kind === 'sphere'
            ? getOrigin(other).sub(center)
            : getAxis(other),
        ),
      );
  });
}
