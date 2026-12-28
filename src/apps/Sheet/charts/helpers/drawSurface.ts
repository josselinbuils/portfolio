import { type Rect } from '../../components/Grid/helpers/view';
import { type Chart, type ChartGroup } from '../types';
import { type LabelOptions } from './drawLabels';
import { drawFace, mixFill } from './drawRelief';
import { type Point } from './getPoint';
import { AXIS_GAP } from './layoutPlot';
import { applyStroke, type ResolvedStroke, resolveStroke } from './looks';
import { readSurface } from './readSurface';
import { type HeightPoint, splitByBands } from './splitByBands';
import {
  createTextBlock,
  drawTextBlock,
  getSeriesName,
  type TextBlock,
} from './texts';

/** Place in the box of the chart: along the categories, to the top and along the series, from 0 to 1. */
type Place = readonly [across: number, up: number, back: number];

/** How the box is on the screen. */
type View = {
  /** The heights are then written at the closest corner of the left. */
  areRowsAtRight: boolean;
  /** From the reader, to draw the closest parts last. */
  getDistance: (place: Place) => number;
  /** Whether it is seen from above. */
  isFlat: boolean;
  project: (place: Place) => Point;
  /** Sides that are behind the surface. */
  walls: { across: 0 | 1; back: 0 | 1 };
};

const DEFAULT_HEIGHT = 0.5;
const DEPTH_RANGE = [0.3, 1.5];
/** Corners of the box, in the order of its edges. */
const FLOOR: Place[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
];
/** Where the light comes from. */
const LIGHT: Place = [-0.4, 1, -0.4];
const LINE_COLOR = '#868686';
/** Whatever the number of cells, along each side. */
const LINE_COUNT_MAX = 80;
/** Of a color that the slopes lose. */
const SHADE = 0.25;
/** From where the heights are only seen by their colors. */
const TOP_VIEW_ANGLE = 85;

/** Draws values over a grid, as a relief or as a map if it is seen from above. */
export function drawSurface(
  context: CanvasRenderingContext2D,
  chart: Chart,
  group: ChartGroup,
  plot: Rect,
  options: LabelOptions,
): void {
  const surface = readSurface(chart, group, options);
  const { bands, scale, series, valueAxis } = surface;
  const [firstSeries] = series;
  const columnCount = Math.max(0, ...series.map(({ spans }) => spans.length));

  if (series.length < 2 || columnCount < 2) {
    return;
  }
  const columns = pickIndexes(columnCount);
  const rows = pickIndexes(series.length);
  const axes = group.axisIds.flatMap((id) => chart.axes.get(id) ?? []);
  const categoryAxis = axes.find((axis) => !axis.isValue && !axis.isDepth);
  const depthAxis = axes.find((axis) => axis.isDepth);
  const createNames = (
    axis: typeof categoryAxis,
    indexes: readonly number[],
    getText: (index: number) => string,
  ): TextBlock[] =>
    axis?.isDeleted || axis?.labelPosition === 'none'
      ? []
      : indexes.map((index) =>
          createTextBlock(
            getText(index),
            axis?.font ?? chart.font,
            plot.width / 5,
            1,
          ),
        );
  const names = {
    columns: createNames(
      categoryAxis,
      columns,
      (index) => firstSeries.categories.at(index)?.text ?? String(index + 1),
    ),
    rows: createNames(depthAxis, rows, (index) =>
      getSeriesName(options.read, series[index].series),
    ),
    values: createNames(valueAxis, [...scale.ticks.keys()], (index) =>
      surface.formatNumber(scale.ticks[index]),
    ),
  };
  const view = createView(chart, plot, names, series.length / columnCount);
  const { areRowsAtRight, getDistance, isFlat, project, walls } = view;
  const getPlace = (row: number, column: number): Place => [
    column / (columnCount - 1),
    Math.min(
      Math.max(scale.getRatio(series[row].spans[column]?.end ?? 0), 0),
      1,
    ),
    row / (series.length - 1),
  ];
  const gridStroke = resolveStroke(
    valueAxis?.gridLine ?? valueAxis?.line,
    LINE_COLOR,
  );
  const limits = scale.ticks.map(scale.getRatio);

  if (!isFlat) {
    drawBoxLines(context, view, limits, gridStroke);
  }
  const cells = rows.slice(1).flatMap((row, rank) =>
    columns.slice(1).map((column, index) => {
      const corners = [
        getPlace(rows[rank], columns[index]),
        getPlace(rows[rank], column),
        getPlace(row, column),
        getPlace(row, columns[index]),
      ];

      return { corners, distance: getDistance(getMiddle(corners)) };
    }),
  );
  const toHeightPoint = (place: Place): HeightPoint => ({
    ...project(place),
    value: place[1],
  });

  context.lineJoin = 'round';

  const faces = cells
    .toSorted((a, b) => b.distance - a.distance)
    .flatMap(({ corners }) => {
      const middle = getMiddle(corners);

      return corners.flatMap((corner, index) => {
        const next = corners[(index + 1) % corners.length];
        const triangle = [corner, next, middle];
        // Without its colors, a relief only has the sides of its cells
        const shape = group.isWireframe && !isFlat ? [corner, next] : triangle;
        const shade = isFlat ? 1 : 1 - SHADE * getShade(triangle);

        return splitByBands(shape.map(toHeightPoint), limits).map((piece) => ({
          ...piece,
          shade,
        }));
      });
    });

  // On a map, each band goes a little over the edges of the lower one
  (isFlat ? faces.toSorted((a, b) => a.band - b.band) : faces).forEach(
    ({ band, points, shade }) => {
      const { fill } = bands[band]?.look ?? {};

      if (!fill) {
        return;
      }
      if (!group.isWireframe) {
        const color = mixFill(fill, '#000000', shade);

        // The stroke hides the seams between the pieces
        drawFace(context, points, {
          fill: color,
          stroke: { color, width: 1.2 },
        });
        return;
      }
      context.lineWidth = 1;
      context.setLineDash([]);
      context.strokeStyle = fill;
      context.beginPath();
      points.forEach((point, index) => {
        const next = points[(index + 1) % points.length];

        // On a map, only the limits of the bands are drawn
        if (
          !isFlat ||
          (point.value === next.value && point.value === limits[band + 1])
        ) {
          context.moveTo(point.x, point.y);
          context.lineTo(next.x, next.y);
        }
      });
      context.stroke();
    },
  );
  if (isFlat) {
    drawFace(context, FLOOR.map(project), { fill: null, stroke: gridStroke });
  }
  drawNames(
    context,
    names.columns,
    columns.map((column) =>
      project([column / (columnCount - 1), 0, 1 - walls.back]),
    ),
    'bottom',
  );
  drawNames(
    context,
    names.rows,
    rows.map((row) =>
      project([1 - walls.across, 0, row / (series.length - 1)]),
    ),
    areRowsAtRight ? 'right' : 'left',
  );
  if (!isFlat) {
    const [side, back] = areRowsAtRight
      ? [walls.across, 1 - walls.back]
      : [1 - walls.across, walls.back];

    drawNames(
      context,
      names.values,
      limits.map((up) => project([side, up, back])),
      'left',
    );
  }
}

/** Fits the box in the plot, with room for its names. */
function createView(
  { relief }: Pick<Chart, 'relief'>,
  { height, width, x, y }: Rect,
  names: { columns: TextBlock[]; rows: TextBlock[]; values: TextBlock[] },
  /** Number of series for each category. */
  gridRatio: number,
): View {
  const { around, over } = relief?.turns ?? { around: 0, over: 90 };
  const isFlat = over >= TOP_VIEW_ANGLE;
  const getWidth = (blocks: readonly TextBlock[]): number =>
    Math.max(0, ...blocks.map((block) => block.width + AXIS_GAP));
  const [turn, tilt] = [around, over].map((angle) => (angle * Math.PI) / 180);
  const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
  const walls = {
    across: isFlat || sine >= 0 ? 0 : 1,
    back: isFlat || cosine >= 0 ? 1 : 0,
  } as const;
  const areRowsAtRight = (walls.across === 0) === (walls.back === 1);
  const sides = {
    left: getWidth(names.columns) / 2,
    right: getWidth(names.rows),
  };

  if (!isFlat) {
    const rowSide = areRowsAtRight ? 'right' : 'left';

    sides.left = Math.max(sides.left, getWidth(names.values));
    sides.right = getWidth(names.columns) / 2;
    sides[rowSide] = Math.max(sides[rowSide], getWidth(names.rows));
  }
  const bottom = Math.max(
    0,
    ...names.columns.map((block) => block.height + AXIS_GAP),
  );
  const room = {
    height: Math.max(height - bottom, 1),
    width: Math.max(width - sides.left - sides.right, 1),
    x: x + sides.left,
    y,
  };

  if (isFlat) {
    return {
      areRowsAtRight,
      getDistance: () => 0,
      isFlat,
      project: ([across, , back]) => ({
        x: room.x + across * room.width,
        y: room.y + (1 - back) * room.height,
      }),
      walls,
    };
  }
  const [depthMin, depthMax] = DEPTH_RANGE;
  const depth = Math.min(
    Math.max((relief?.depth ?? 1) * gridRatio, depthMin),
    depthMax,
  );
  const boxHeight = relief?.height ?? DEFAULT_HEIGHT;
  const getDistance = ([across, , back]: Place): number =>
    (back - 0.5) * depth * cosine - (across - 0.5) * sine;
  // With a width of 1
  const turnPlace = (place: Place): Point => ({
    x: (place[0] - 0.5) * cosine + (place[2] - 0.5) * depth * sine,
    y:
      -place[1] * boxHeight * Math.cos(tilt) -
      getDistance(place) * Math.sin(tilt),
  });
  const corners = [0, 1]
    .flatMap((up) => FLOOR.map(([across, , back]): Place => [across, up, back]))
    .map(turnPlace);
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, end] = [Math.min(...ys), Math.max(...ys)];
  const size = Math.min(room.width / (right - left), room.height / (end - top));

  return {
    areRowsAtRight,
    getDistance,
    isFlat,
    project: (place) => {
      const point = turnPlace(place);

      return {
        x: room.x + room.width / 2 + (point.x - (left + right) / 2) * size,
        y: room.y + room.height / 2 + (point.y - (top + end) / 2) * size,
      };
    },
    walls,
  };
}

/** With the limits of the bands on the sides that are behind the surface. */
function drawBoxLines(
  context: CanvasRenderingContext2D,
  { project, walls }: View,
  limits: readonly number[],
  stroke: ResolvedStroke,
): void {
  const { across, back } = walls;

  drawFace(context, FLOOR.map(project), { fill: null, stroke });

  if (!applyStroke(context, stroke)) {
    return;
  }
  limits.forEach((up) => {
    context.beginPath();
    [
      project([across, up, 1 - back]),
      project([across, up, back]),
      project([1 - across, up, back]),
    ].forEach((point) => context.lineTo(point.x, point.y));
    context.stroke();
  });
}

/** Without the ones that would be on each other. */
function drawNames(
  context: CanvasRenderingContext2D,
  names: readonly TextBlock[],
  points: readonly Point[],
  side: 'bottom' | 'left' | 'right',
): void {
  const [first, last] = [points.at(0), points.at(-1)];

  if (!first || !last || names.length === 0) {
    return;
  }
  const steps = points.length - 1;
  const size = Math.max(
    ...names.map(({ height, width }) =>
      side === 'bottom' ? width + AXIS_GAP : height,
    ),
  );
  const distance = Math.abs(
    side === 'bottom' ? last.x - first.x : last.y - first.y,
  );
  const step = Math.max(Math.ceil((size * steps) / distance), 1);

  names.forEach((block, index) => {
    const { x, y } = points[index];

    if (index % step !== 0) {
      return;
    }
    if (side === 'bottom') {
      drawTextBlock(context, block, x, y + AXIS_GAP + block.height / 2);
    } else {
      drawTextBlock(
        context,
        block,
        x + (side === 'left' ? -1 : 1) * AXIS_GAP,
        y,
        {
          align: side === 'left' ? 'right' : 'left',
        },
      );
    }
  });
}

function getMiddle(corners: readonly Place[]): Place {
  const getMean = (axis: 0 | 1 | 2): number =>
    corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length;

  return [getMean(0), getMean(1), getMean(2)];
}

/** From 0 for a face that is turned to the light, at the top left. */
function getShade([first, second, third]: readonly Place[]): number {
  const [a, b] = [second, third].map((place) =>
    place.map((value, axis) => value - first[axis]),
  );
  const normal = [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const light = LIGHT.reduce(
    (sum, value, axis) => sum + value * normal[axis],
    0,
  );

  return 1 - Math.abs(light) / (Math.hypot(...normal) * Math.hypot(...LIGHT));
}

/** All the indexes unless there are too many of them, with the last one. */
function pickIndexes(count: number): number[] {
  const step = Math.ceil(count / LINE_COUNT_MAX);

  return Array.from({ length: count }, (_, index) => index).filter(
    (index) => index % step === 0 || index === count - 1,
  );
}
