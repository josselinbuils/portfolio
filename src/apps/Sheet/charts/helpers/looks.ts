import {
  type Chart,
  type ChartGroup,
  type ChartMarker,
  type ChartSeries,
  type Paint,
  type Stroke,
} from '../types';

/** Colors of a series or of a point, once the automatic ones are chosen. */
export type Look = {
  fill: null | string;
  /** Only for a line. */
  marker?: Omit<ChartMarker, 'stroke'> & { stroke: ResolvedStroke };
  stroke: ResolvedStroke;
};

export type ResolvedStroke = Stroke & { color: null | string; width: number };

const AUTOMATIC_SYMBOLS = [
  'diamond',
  'square',
  'triangle',
  'x',
  'star',
  'circle',
  'plus',
  'dash',
  'dot',
];
const LINE_WIDTH = 3;

export function applyStroke(
  context: CanvasRenderingContext2D,
  { color, dash, width }: ResolvedStroke,
): boolean {
  context.strokeStyle = color ?? 'transparent';
  context.lineWidth = width;
  context.setLineDash(dash?.map((length) => length * width) ?? []);

  return color !== null;
}

/** Of a point if its index is given. */
export function getLook(
  { getColor }: Pick<Chart, 'getColor'>,
  group: ChartGroup,
  series: ChartSeries,
  pointIndex?: number,
): Look {
  const point =
    pointIndex === undefined ? undefined : series.points.get(pointIndex);
  const color = getColor(
    group.variesColors && pointIndex !== undefined ? pointIndex : series.index,
  );
  const isLine = isLineGroup(group);
  const stroke = resolveStroke(
    { ...series.stroke, ...removeUnset(point?.stroke) },
    isLine ? color : null,
    isLine ? LINE_WIDTH : 1,
  );

  if (!isLine) {
    return { fill: resolve(point?.fill, series.fill, color), stroke };
  }
  const marker = point?.marker ?? series.marker;
  const symbol =
    marker.symbol ?? AUTOMATIC_SYMBOLS[series.index % AUTOMATIC_SYMBOLS.length];

  return {
    fill: null,
    marker: {
      ...marker,
      fill: resolve(marker.fill, series.marker.fill, color),
      stroke: resolveStroke(
        marker.stroke,
        resolve(series.marker.stroke.color, color),
        1,
      ),
      symbol,
    },
    stroke,
  };
}

/** Whether its series only have a line and marks. */
export function isLineGroup({ isFilled, kind }: ChartGroup): boolean {
  return !isFilled && ['line', 'radar', 'scatter'].includes(kind);
}

export function resolveStroke(
  stroke: Stroke | undefined,
  color: null | string,
  width = 1,
): ResolvedStroke {
  return {
    ...stroke,
    color: resolve(stroke?.color, color),
    width: stroke?.width ?? width,
  };
}

function removeUnset(stroke: Stroke | undefined): Partial<Stroke> {
  return Object.fromEntries(
    Object.entries(stroke ?? {}).filter(([, value]) => value !== undefined),
  );
}

/** The first paint that is chosen, which can be nothing. */
function resolve(...paints: [...Paint[], null | string]): null | string {
  return paints.find((paint) => paint !== undefined) ?? null;
}
