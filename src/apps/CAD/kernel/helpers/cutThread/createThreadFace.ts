import type {
  Geom_BSplineSurface,
  TopoDS_Face,
  TopoDS_Shape,
} from 'replicad-opencascadejs';

import { getOC, localGC } from 'replicad';

import { type Point2, type Point3 } from '../../../types/Feature';
import { add } from '../../../utils/plane';
import { evaluate, type ThreadCell, TURN } from './getThreadCells';

/** Of the edges, in millimetres. */
const TOLERANCE = 1e-5;
const DEGREE = 5;
/** How far a surface follows a circle with a single curve: the gap is then a millionth of the radius. */
const SPAN_ANGLE = Math.PI / 8;
/**
 * Weights of the first two derivatives of a curve in its poles, where it starts,
 * where two of its parts meet and where it ends.
 */
const FIRST_POLES = [
  [0, 0],
  [1 / 5, 0],
  [2 / 5, 1 / 20],
];
const POLES = [
  [-2 / 5, 1 / 20],
  [0, -1 / 20],
  [2 / 5, 1 / 20],
];
const LAST_POLES = [
  [-2 / 5, 1 / 20],
  [-1 / 5, 0],
  [0, 0],
];
/** More than a turn needs. */
const SPANS_MAX = 100;

/** The angles go from x to y, which is the other way around for a left-handed thread. */
export type ThreadFrame = {
  direction: Point3;
  origin: Point3;
  pitch: number;
  x: Point3;
  y: Point3;
};

type ThreadSurface = {
  /** Where an angle and a height are on the surface. */
  getPoint: (corner: Point2) => Point2;
  surface: Geom_BSplineSurface;
};

/** Closes what is between several faces. */
export function createSolid(faces: TopoDS_Shape[]): TopoDS_Shape {
  const oc = getOC();
  const sewing = new oc.BRepBuilderAPI_Sewing(10 * TOLERANCE);
  faces.forEach((face) => sewing.Add(face));
  sewing.Perform();

  const fixer = new oc.ShapeFix_Solid();
  const solid = fixer.SolidFromShell(oc.TopoDS.Shell(sewing.SewedShape()));
  [fixer, sewing].forEach((item) => item.delete());

  return solid;
}

/** Rolls a part of a thread around its axis. */
export function createThreadFace(
  cell: ThreadCell,
  frame: ThreadFrame,
): TopoDS_Face {
  const oc = getOC();
  const [keep, clean] = localGC();
  const { getPoint, surface } = createSurface(cell, frame);
  const wire = keep(new oc.BRepBuilderAPI_MakeWire());
  const points = cell.corners.map(getPoint);

  points.forEach(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    const start = keep(new oc.gp_Pnt2d(x, y));
    const direction = keep(new oc.gp_Dir2d(nextX - x, nextY - y));
    const line = keep(new oc.Geom2d_Line(start, direction));
    const length = Math.hypot(nextX - x, nextY - y);
    const edge = keep(new oc.BRepBuilderAPI_MakeEdge(line, surface, 0, length));

    wire.Add(edge.Edge());
  });
  const face = keep(
    new oc.BRepBuilderAPI_MakeFace(keep(surface), wire.Wire(), true),
  ).Face();
  oc.BRepLib.BuildCurves3d(
    face,
    TOLERANCE,
    oc.GeomAbs_Shape.GeomAbs_C2,
    DEGREE,
    SPANS_MAX,
  );
  clean();

  return face;
}

/** Two of its sides follow the turns of the thread. */
function createSurface(
  { corners, radius }: ThreadCell,
  { direction, origin, pitch, x, y }: ThreadFrame,
): ThreadSurface {
  const oc = getOC();
  const [keep, clean] = localGC();
  const slope = pitch / TURN;
  const getPoint = ([angle, height]: Point2): Point2 => [
    angle,
    height - slope * angle,
  ];
  const points = corners.map(getPoint);
  const [[first, last], sides] = [0, 1].map((axis) => {
    const values = points.map((point) => point[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
  const count = Math.ceil((last - first) / SPAN_ANGLE);
  const span = (last - first) / count;
  const growth = radius.angle + radius.height * slope;
  const poles = keep(
    new oc.NCollection_Array2_gp_Pnt(1, 3 * (count + 1), 1, sides.length),
  );
  const pole = keep(new oc.gp_Pnt());

  sides.forEach((side, column) => {
    for (let index = 0; index <= count; index++) {
      const angle = first + index * span;
      const distance = evaluate(radius, [angle, slope * angle + side]);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];

      const weights =
        index === 0 ? FIRST_POLES : index === count ? LAST_POLES : POLES;

      weights.forEach(([speed, acceleration], row) => {
        const [step, turn] = [speed * span, acceleration * span ** 2];
        const along = distance * (1 - turn) + growth * step;
        const across = distance * step + 2 * growth * turn;

        pole.SetCoord(
          ...add(
            add(
              add(origin, x, along * cos - across * sin),
              y,
              along * sin + across * cos,
            ),
            direction,
            slope * (angle + step) + side,
          ),
        );
        poles.SetValue(3 * index + row + 1, column + 1, pole);
      });
    }
  });
  const knots = Array.from(
    { length: count + 1 },
    (_, index) => first + index * span,
  );
  const [knotArray, sideArray] = [knots, sides].map((values) =>
    keep(fill(new oc.NCollection_Array1_double(1, values.length), values)),
  );
  const [knotCounts, sideCounts] = [
    knots.map((_, index) => (index % count === 0 ? DEGREE + 1 : 3)),
    [2, 2],
  ].map((values) =>
    keep(fill(new oc.NCollection_Array1_int(1, values.length), values)),
  );
  const surface = new oc.Geom_BSplineSurface(
    poles,
    knotArray,
    sideArray,
    knotCounts,
    sideCounts,
    DEGREE,
    1,
  );
  clean();

  return { getPoint, surface };
}

function fill<
  Values extends { SetValue: (index: number, value: number) => void },
>(array: Values, values: number[]): Values {
  values.forEach((value, index) => array.SetValue(index + 1, value));

  return array;
}
