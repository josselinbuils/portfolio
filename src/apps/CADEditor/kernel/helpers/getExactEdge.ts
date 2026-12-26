import type { BRepAdaptor_Curve, TopoDS_Shape } from 'replicad-opencascadejs';

import { getOC } from 'replicad';

import { type Point3 } from '../../types/Feature';

/** Beyond, the curve comes from a file and not from a sketch. */
const KNOTS_MAX = 100;

/** Points of an edge, which the mesh only gives with 7 digits. */
export type ExactEdge = {
  /** Points where a smooth curve goes from a part to the next one. */
  knots?: Point3[];
  points: Point3[];
};

/** The points are evenly spread. */
export function getExactEdge(
  edge: TopoDS_Shape,
  segmentCount: number,
): ExactEdge {
  const oc = getOC();
  const curve = new oc.BRepAdaptor_Curve(oc.TopoDS.Edge(edge));
  const [first, last] = [curve.FirstParameter(), curve.LastParameter()];
  const knots = readKnots(curve);
  const points = Array.from({ length: segmentCount + 1 }, (_, index) =>
    getCurvePoint(curve, first + (index * (last - first)) / segmentCount),
  );
  curve.delete();

  return { knots, points };
}

/** Undefined when the edge is not a smooth curve like the splines of the sketches. */
export function getKnots(edge: TopoDS_Shape): Point3[] | undefined {
  const oc = getOC();
  const curve = new oc.BRepAdaptor_Curve(oc.TopoDS.Edge(edge));
  const knots = readKnots(curve);
  curve.delete();

  return knots;
}

function getCurvePoint(curve: BRepAdaptor_Curve, parameter: number): Point3 {
  const point = curve.EvalD0(parameter);
  const coordinates: Point3 = [point.X(), point.Y(), point.Z()];
  point.delete();

  return coordinates;
}

function readKnots(curve: BRepAdaptor_Curve): Point3[] | undefined {
  if (
    curve.GetType() !== getOC().GeomAbs_CurveType.GeomAbs_BSplineCurve ||
    curve.NbKnots() > KNOTS_MAX
  ) {
    return;
  }
  const [first, last] = [curve.FirstParameter(), curve.LastParameter()];
  const margin = 1e-6 * (last - first);
  const spline = curve.BSpline();
  const parameters = Array.from({ length: spline.NbKnots() }, (_, index) =>
    spline.Knot(index + 1),
  ).filter(
    (parameter) => parameter > first + margin && parameter < last - margin,
  );
  spline.delete();

  return [first, ...parameters, last].map((parameter) =>
    getCurvePoint(curve, parameter),
  );
}
