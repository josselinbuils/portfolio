import {
  type AnyShape,
  Blueprint,
  cast,
  CompoundSketch,
  Curve2D,
  draw,
  Drawing,
  drawRectangle,
  drawSingleCircle,
  getOC,
  type Plane,
  Sketch,
  Sketches,
  type SketchInterface,
} from 'replicad';

import { type Point2, type SketchShape } from '../../types/Feature';
import { type Outlines } from '../../utils/sketchAreas';
import { getDistance } from '../../utils/sketchEntities';
import { getNestingDepths, groupOutlines } from '../../utils/sketchProfile';
import { getSides, type Side } from '../../utils/sketchSides';
import { FeatureError } from './FeatureError';

const DEGREE = 3;
const KNOT_TOLERANCE = 1e-6;

/** Side that is a curve. */
type CurvedSide = Side & { controls: [Point2, Point2] };

type OutlineGroup = ReturnType<typeof groupOutlines>[number];

type OutlineSketch = SketchInterface | Sketches;

/** Fills some outlines, the ones inside of another one being its holes. */
export function drawOutlines(
  { areTouching, shapes }: Outlines,
  plane: Plane,
): OutlineSketch {
  const groups = groupOutlines(shapes);

  return (
    (areTouching ? undefined : combineOutlines(shapes, groups, plane)) ??
    cutHoles(groups, plane)
  );
}

/**
 * Numbers the faces like in the documents that already refer to them. Undefined
 * when the library gets it wrong, as it sometimes loses an outline.
 */
function combineOutlines(
  shapes: SketchShape[],
  groups: OutlineGroup[],
  plane: Plane,
): OutlineSketch | undefined {
  const depths = getNestingDepths(shapes);
  const [first, ...others] = shapes
    .map((shape, index) => ({ depth: depths[index], shape }))
    // From the outside to the inside: a hole can itself contain another shape
    .sort((a, b) => a.depth - b.depth);

  try {
    const sketch = others
      .reduce(
        (drawing, { depth, shape }) =>
          depth % 2 === 0
            ? drawing.fuse(drawShape(shape))
            : drawing.cut(drawShape(shape)),
        drawShape(first.shape),
      )
      .sketchOnPlane(plane);
    const parts = sketch instanceof Sketches ? sketch.sketches : [sketch];
    const wireCount = parts.reduce(
      (count, part) =>
        count + (part instanceof CompoundSketch ? part.sketches.length : 1),
      0,
    );
    return parts.length === groups.length && wireCount === shapes.length
      ? sketch
      : undefined;
  } catch {
    // Handled like a wrong result
  }
}

/** A single curve, so that a spline makes a single face. */
function createSpline(sides: CurvedSide[]): Curve2D {
  const oc = getOC();
  const poles = new oc.NCollection_Array1_gp_Pnt2d(
    1,
    DEGREE * sides.length + 1,
  );
  const knots = new oc.NCollection_Array1_double(1, sides.length + 1);
  const multiplicities = new oc.NCollection_Array1_int(1, sides.length + 1);
  let length = 1;
  let knot = 0;

  [
    sides[0].points[0],
    ...sides.flatMap(({ controls, points: [, end] }) => [...controls, end]),
  ].forEach(([x, y], index) => {
    const pole = new oc.gp_Pnt2d(x, y);
    poles.SetValue(index + 1, pole);
    pole.delete();
  });
  knots.SetValue(1, knot);
  multiplicities.SetValue(1, DEGREE + 1);

  sides.forEach((side, index) => {
    const isLast = index === sides.length - 1;
    // The curve is travelled at the same speed before and after each point
    length *= index > 0 ? getSpeedRatio(sides[index - 1], side) : 1;
    knot += length;
    knots.SetValue(index + 2, knot);
    multiplicities.SetValue(index + 2, isLast ? DEGREE + 1 : DEGREE);
  });
  const curve = new oc.Geom2d_BSplineCurve(
    poles,
    knots,
    multiplicities,
    DEGREE,
  );
  [poles, knots, multiplicities].forEach((array) => array.delete());

  // Says that the curve is smooth, otherwise it is handled as several ones
  for (let index = sides.length; index > 1; index--) {
    curve.RemoveKnot(index, 1, KNOT_TOLERANCE);
  }
  return new Curve2D(curve);
}

/** A hole must share the points it has in common with its outline, which only the booleans of the faces do. */
function cutHoles(groups: OutlineGroup[], plane: Plane): Sketches {
  const oc = getOC();
  const createFace = (shape: SketchShape) =>
    (drawShape(shape).sketchOnPlane(plane) as Sketch).face();
  const cut = (face: AnyShape, hole: AnyShape) => {
    const progress = new oc.Message_ProgressRange();
    const operation = new oc.BRepAlgoAPI_Cut(
      face.wrapped,
      hole.wrapped,
      progress,
    );
    const result = cast(operation.Shape());
    operation.delete();
    progress.delete();

    return result;
  };
  const faces = groups.flatMap(
    ({ holes, outline }) =>
      holes.map(createFace).reduce<AnyShape>(cut, createFace(outline)).faces,
  );

  return new Sketches(
    faces.map(
      (face) =>
        new CompoundSketch(
          // Each one deletes the face
          [face.clone().outerWire(), ...face.innerWires()].map(
            (wire) =>
              new Sketch(wire, {
                defaultDirection: plane.zDir,
                defaultOrigin: plane.origin,
              }),
          ),
        ),
    ),
  );
}

function drawShape(shape: SketchShape): Drawing {
  switch (shape.type) {
    case 'circle':
      return drawSingleCircle(shape.diameter / 2).translate(shape.x, shape.y);
    case 'polyline':
    case 'spline':
      return drawSides(getSides(shape));
    case 'rectangle':
      return drawRectangle(shape.width, shape.height).translate(
        shape.x,
        shape.y,
      );
    default:
      throw new FeatureError('Only closed shapes can be used.');
  }
}

function drawSides(sides: Side[]): Drawing {
  if (!sides.some(({ controls }) => controls)) {
    return sides
      .reduce(
        (pen, { height, points: [, end] }) =>
          height ? pen.sagittaArcTo(end, height) : pen.lineTo(end),
        draw(sides[0].points[0]),
      )
      .close();
  }
  return new Drawing(
    new Blueprint(
      groupSides(sides).flatMap((group) => {
        if (group.every(isCurved)) {
          return [createSpline(group)];
        }
        const [{ height, points }] = group;
        const pen = draw(points[0]);

        return (
          height ? pen.sagittaArcTo(points[1], height) : pen.lineTo(points[1])
        ).done().blueprint.curves;
      }),
    ),
  );
}

/** Speed at the start of a curve compared to the one at the end of the previous one. */
function getSpeedRatio(side: CurvedSide, next: CurvedSide): number {
  return (
    getDistance(next.points[0], next.controls[0]) /
    getDistance(side.controls[1], side.points[1])
  );
}

/** Puts together the curves that are parts of a same smooth one. */
function groupSides(sides: Side[]): Side[][] {
  const groups = sides.reduce<Side[][]>((result, side) => {
    const last = result.at(-1);

    return last && isSmooth(last.at(-1)!, side)
      ? result.with(-1, [...last, side])
      : [...result, [side]];
  }, []);
  const [first] = groups;
  const last = groups.at(-1)!;

  // An outline can start in the middle of a curve
  return groups.length > 1 && isSmooth(last.at(-1)!, first[0])
    ? [[...last, ...first], ...groups.slice(1, -1)]
    : groups;
}

function isCurved(side: Side): side is CurvedSide {
  return side.controls !== undefined;
}

/** Whether the direction and the curvature are the same on both sides of the point they share. */
function isSmooth(side: Side, next: Side): boolean {
  if (!isCurved(side) || !isCurved(next)) {
    return false;
  }
  const ratio = getSpeedRatio(side, next);
  const [first, second, end] = [...side.controls, side.points[1]];
  const [start, nextFirst, nextSecond] = [next.points[0], ...next.controls];

  return [0, 1].every(
    (axis) =>
      Math.abs(
        nextFirst[axis] - start[axis] - ratio * (end[axis] - second[axis]),
      ) < KNOT_TOLERANCE &&
      Math.abs(
        nextSecond[axis] -
          2 * nextFirst[axis] +
          start[axis] -
          ratio ** 2 * (end[axis] - 2 * second[axis] + first[axis]),
      ) < KNOT_TOLERANCE,
  );
}
