import { type Rect } from '../../components/Grid/helpers/view';
import { mixColors } from '../../file/helpers/colors';
import { type Shape } from '../types';
import { type Point } from './getPoint';
import { type Frame } from './layoutPlot';
import { type Layer, type ReliefLayout } from './layoutRelief';
import { applyStroke, type Look, resolveStroke } from './looks';
import { drawTextBlock } from './texts';

const GAP = 6;
const LINE_COLOR = '#868686';
/** Share of the color that a face keeps, the rest being white or black. */
const LIGHT = 0.75;
const SHADE = 0.7;

/** Draws an area with its top, whose points go from the left to the right. */
export function drawBlock(
  context: CanvasRenderingContext2D,
  tops: readonly Point[],
  bottoms: readonly Point[],
  { fill, stroke }: Look,
  { depth }: ReliefLayout,
  layer: Layer,
): void {
  const [frontTops, backTops] = getEdges(tops, depth, layer);
  const [frontBottoms, backBottoms] = getEdges(bottoms, depth, layer);
  const last = tops.length - 1;

  if (last < 0) {
    return;
  }
  drawTops(context, frontTops, backTops, { fill, stroke });
  drawFace(
    context,
    [frontTops[last], backTops[last], backBottoms[last], frontBottoms[last]],
    { fill: darken(fill), stroke },
  );
  drawFace(context, [...frontTops, ...frontBottoms.toReversed()], {
    fill,
    stroke,
  });
}

/** Draws a bar with its top and its right side. */
export function drawBox(
  context: CanvasRenderingContext2D,
  { height, width, x, y }: Rect,
  look: Look,
  relief: ReliefLayout,
  layer: Layer,
): void {
  drawBlock(
    context,
    [
      { x, y },
      { x: x + width, y },
    ],
    [
      { x, y: y + height },
      { x: x + width, y: y + height },
    ],
    look,
    relief,
    layer,
  );
}

export function drawFace(
  context: CanvasRenderingContext2D,
  points: readonly Point[],
  { fill, stroke }: Look,
): void {
  context.beginPath();
  points.forEach(({ x, y }) => context.lineTo(x, y));
  context.closePath();

  if (fill !== null) {
    context.fillStyle = fill;
    context.fill();
  }
  context.lineJoin = 'round';

  if (applyStroke(context, stroke)) {
    context.stroke();
  }
}

/** Names of the series that are behind each other, at the right of the floor. */
export function drawLayerNames(
  context: CanvasRenderingContext2D,
  { height, width, x, y }: Rect,
  { depth, labels }: ReliefLayout,
): void {
  labels.forEach(({ block, place }) => {
    drawTextBlock(
      context,
      block,
      x + width + depth.x * place + GAP,
      y + height - depth.y * place,
      { align: 'left' },
    );
  });
}

/** Draws a line as a ribbon. */
export function drawRibbon(
  context: CanvasRenderingContext2D,
  points: readonly Point[],
  look: Look,
  { depth }: ReliefLayout,
  layer: Layer,
): void {
  const [fronts, backs] = getEdges(points, depth, layer);

  drawTops(context, fronts, backs, look);
}

/** Behind the series, with the grid lines. */
export function drawWalls(
  context: CanvasRenderingContext2D,
  frames: readonly Frame[],
  { height, width, x, y }: Rect,
  { depth, relief }: ReliefLayout,
): void {
  const [right, bottom] = [x + width, y + height];
  const move = (point: Point): Point => shift(point, depth, 1);
  const drawWall = (points: Point[], { fill, stroke }: Shape): void => {
    drawFace(context, points, {
      fill: fill ?? null,
      stroke: resolveStroke(stroke, null),
    });
  };

  drawWall(
    [
      { x, y: bottom },
      { x: right, y: bottom },
      move({ x: right, y: bottom }),
      move({ x, y: bottom }),
    ],
    relief.floor,
  );
  drawWall(
    [{ x, y }, move({ x, y }), move({ x, y: bottom }), { x, y: bottom }],
    relief.sideWall,
  );
  drawWall(
    [
      move({ x, y }),
      move({ x: right, y }),
      move({ x: right, y: bottom }),
      move({ x, y: bottom }),
    ],
    relief.backWall,
  );

  for (const { axis, isHorizontal, marks } of frames.flatMap(
    ({ axes }) => axes,
  )) {
    if (
      !axis.gridLine ||
      !applyStroke(context, resolveStroke(axis.gridLine, LINE_COLOR))
    ) {
      continue;
    }
    context.beginPath();
    marks.forEach((mark) => {
      const start = isHorizontal
        ? { x: x + mark * width, y: bottom }
        : { x, y: bottom - mark * height };
      const end = isHorizontal ? { ...start, y } : { ...start, x: right };

      [start, move(start), move(end)].forEach((point, index) => {
        if (index === 0) {
          context.moveTo(point.x, point.y);
        } else {
          context.lineTo(point.x, point.y);
        }
      });
    });
    context.stroke();
  }
}

/** With the transparency of the color. */
export function mixFill(color: string, other: string, share: number): string {
  return mixColors(color, other, share) + color.slice(7);
}

export function shift(
  { x, y }: Point,
  depth: ReliefLayout['depth'],
  share: number,
): Point {
  return { x: x + depth.x * share, y: y - depth.y * share };
}

function darken(fill: null | string): null | string {
  return fill && mixFill(fill, '#000000', SHADE);
}

/** One face between two points, darker when it goes up as it is then seen from below. */
function drawTops(
  context: CanvasRenderingContext2D,
  fronts: readonly Point[],
  backs: readonly Point[],
  { fill, stroke }: Look,
): void {
  const light = fill && mixFill(fill, '#ffffff', LIGHT);

  fronts.slice(1).forEach((front, index) => {
    const previous = fronts[index];
    const back = backs[index];
    const isSeenFromBelow =
      (front.x - previous.x) * (back.y - previous.y) -
        (front.y - previous.y) * (back.x - previous.x) >
      0;

    drawFace(context, [previous, front, backs[index + 1], back], {
      fill: isSeenFromBelow ? darken(fill) : light,
      stroke,
    });
  });
}

/** At the front and at the back of a layer. */
function getEdges(
  points: readonly Point[],
  depth: ReliefLayout['depth'],
  { end, start }: Layer,
): [fronts: Point[], backs: Point[]] {
  return [
    points.map((point) => shift(point, depth, start)),
    points.map((point) => shift(point, depth, end)),
  ];
}
