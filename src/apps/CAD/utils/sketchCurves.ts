import { type SketchContent, type SketchShape } from '../types/Feature';
import { type Path } from './paths';
import { getPictureShapes } from './pictureShapes';
import {
  getEnds,
  getEntities,
  isSameEntity,
  isSamePoint,
  isUsed,
  toArc,
} from './sketchEntities';
import { type Fillet, getFillets, getShortenedEnds } from './sketchFillets';
import {
  createClosedShape,
  getSides,
  reverseSide,
  type Side,
  toPath,
} from './sketchSides';

/** Shape whose sides, given by their positions among the curves, go around an area. */
export type ClosedShape = {
  curves: number[];
  /** Position in the sketch of the first shape it is made of. */
  rank: number;
  shape: SketchShape;
};

export type SketchCurve = {
  path: Path;
  /** Position of its shape in the sketch. */
  rank: number;
  /** Undefined for a whole circle. */
  side?: Side;
};

/** Sides of the shapes that bound what is filled, as they are once the corners are rounded. */
export function getSketchCurves(sketch: SketchContent): {
  closedShapes: ClosedShape[];
  curves: SketchCurve[];
  /** Positions of the curves of the shapes that are not closed. */
  openCurves: number[];
} {
  const { shapes } = sketch;
  const fillets = getFillets(sketch).filter(({ lines }) =>
    lines.every(({ shape }) => isUsed(shapes[shape])),
  );
  const closedShapes: ClosedShape[] = [];
  const curves: SketchCurve[] = [];
  const openCurves: number[] = [];

  shapes.forEach((shape, rank) => {
    if (!isUsed(shape)) {
      return;
    }
    if (shape.type === 'picture') {
      getPictureShapes(shape).forEach((outline) => {
        const sides = getSides(outline);
        closedShapes.push({
          curves: sides.map(
            (side) => curves.push({ path: toPath(side), rank, side }) - 1,
          ),
          rank,
          shape: outline,
        });
      });
      return;
    }
    const isRounded = fillets.some(({ lines }) =>
      lines.some((line) => line.shape === rank),
    );
    const sides = (
      isRounded ? getRoundedSides(shapes, rank, fillets) : getSides(shape)
    ).filter(({ points: [start, end] }) => !isSamePoint(start, end));
    const indexes = (
      shape.type === 'circle'
        ? [{ path: toArc(shape), rank }]
        : sides.map((side) => ({ path: toPath(side), rank, side }))
    ).map((curve) => curves.push(curve) - 1);

    if (
      ['circle', 'polyline', 'rectangle'].includes(shape.type) ||
      (shape.type === 'spline' && shape.isClosed)
    ) {
      closedShapes.push({
        curves: indexes,
        rank,
        shape: isRounded ? createClosedShape(sides) : shape,
      });
    } else {
      openCurves.push(...indexes);
    }
  });

  return { closedShapes, curves, openCurves };
}

/** Lines of a shape, each one followed by the fillet of its end when it has one. */
function getRoundedSides(
  shapes: SketchShape[],
  rank: number,
  fillets: Fillet[],
): Side[] {
  return getEntities(shapes[rank], rank)
    .filter(({ kind }) => kind === 'edge')
    .flatMap((edge) => [
      {
        height: 0,
        points: getShortenedEnds(getEnds(shapes, edge), edge, fillets),
      },
      ...fillets
        .filter(({ lines }) => isSameEntity(lines[1], edge))
        .map(({ ends, height }) => reverseSide({ height, points: ends })),
    ]);
}
