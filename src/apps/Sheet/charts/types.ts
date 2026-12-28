import { type CellStyle } from '../types/CellStyle';

/** What the app draws of a chart of the file. */
export type Chart = Shape & {
  /** By id. */
  axes: ReadonlyMap<string, ChartAxis>;
  /** What an empty cell does to a line. */
  blanks: 'gap' | 'span' | 'zero';
  font: ChartFont;
  /** The automatic one of a series, or of a point when each one has its own. */
  getColor: (index: number) => string;
  groups: readonly ChartGroup[];
  hasHiddenCells: boolean;
  /** Whether it is in the recent format of some kinds, that the app only draws. */
  isExtended?: boolean;
  legend?: ChartLegend;
  plot: Shape & { layout?: ChartLayout };
  /** Only for the charts in three dimensions. */
  relief?: ChartRelief;
  title?: ChartTitle;
};

export type ChartAxis = {
  /** Id of the other axis. */
  crossId: string;
  /** Where it crosses the other axis. */
  crossing: 'auto' | 'max' | 'min' | number;
  /** Unit of the dates of a time axis, found from them if it is automatic. */
  dateUnit?: 'auto' | 'days' | 'months' | 'years';
  font: ChartFont;
  /** The one of the cells if missing. */
  format?: string;
  gridLine?: Stroke;
  /** Whether the points are between its marks. */
  hasMiddlePoints: boolean;
  isDeleted: boolean;
  /** Whether it has the names of the series that are behind each other. */
  isDepth: boolean;
  isHorizontal: boolean;
  isReversed: boolean;
  isValue: boolean;
  labelPosition: 'high' | 'low' | 'nextTo' | 'none';
  /** Number of labels up to the next one shown. */
  labelStep?: number;
  line: Stroke;
  logBase?: number;
  max?: number;
  min?: number;
  /** Clockwise, in degrees, found from the size of the labels if missing. */
  rotation?: number;
  step?: number;
  tickMark: 'cross' | 'in' | 'none' | 'out';
  title?: ChartTitle;
};

export type ChartFont = Pick<
  CellStyle,
  'color' | 'fontFamily' | 'fontSize' | 'isBold' | 'isItalic'
>;

/** Series drawn the same way, on the same axes. */
export type ChartGroup = {
  axisIds: readonly string[];
  /** Looks of the bands of a surface, from the lowest one. */
  bands?: ReadonlyMap<number, Shape>;
  /** Only for bubbles. */
  bubbles?: {
    areNegativesShown: boolean;
    /** Whether the values are widths instead of areas. */
    areWidths: boolean;
    scale: number;
  };
  /** From the points of a line to the axis. */
  dropLine?: Stroke;
  /** Of the first slice, clockwise from the top, in degrees. */
  firstAngle: number;
  /** Between the categories, as a share of the width of a bar. */
  gap: number;
  /** Between the series that are behind each other, as a share of their depth. */
  gapDepth: number;
  grouping: 'clustered' | 'percentStacked' | 'stacked';
  /** Between the extreme values of a category. */
  highLowLine?: Stroke;
  /** Share of a doughnut. */
  holeSize: number;
  /** Whether what would be lines has an area. */
  isFilled: boolean;
  isHorizontal: boolean;
  /** Whether the series are behind each other. */
  isInDepth: boolean;
  /** Whether a surface only has its lines. */
  isWireframe?: boolean;
  kind:
    | 'area'
    | 'bar'
    | 'bubble'
    | 'doughnut'
    | 'line'
    | 'pie'
    | 'radar'
    | 'scatter'
    | 'sunburst'
    | 'surface'
    | 'treemap';
  /** Share of a bar that the next one covers. */
  overlap: number;
  /** Where a treemap has the names of what holds other tiles. */
  parentLabels?: 'banner' | 'none' | 'overlapping';
  series: readonly ChartSeries[];
  /** Between the first and the last series. */
  upDownBars?: { down: Shape; gap: number; up: Shape };
  /** Whether each point has its own color. */
  variesColors: boolean;
};

export type ChartLabels = {
  font: ChartFont;
  format?: string;
  /** From its usual place, in shares of the size of the chart. */
  offset: { x: number; y: number };
  /** Such as outEnd, in the words of the format. */
  position?: string;
  separator: string;
  shown: readonly ('category' | 'percent' | 'series' | 'size' | 'value')[];
  /** Instead of what is shown. */
  text?: string;
};

/** In shares of the size of the chart. */
export type ChartLayout = {
  height?: number;
  /** Whether it is about the plot without the labels of its axes. */
  isInner?: boolean;
  width?: number;
  x: number;
  y: number;
};

export type ChartLegend = {
  font: ChartFont;
  /** Entries that are not shown. */
  hiddenEntries: ReadonlySet<number>;
  isOverlay: boolean;
  layout?: ChartLayout;
  position: 'bottom' | 'left' | 'right' | 'top';
};

export type ChartMarker = Shape & {
  /** In pixels. */
  size: number;
  /** Such as circle or none, in the words of the format. */
  symbol?: string;
};

export type ChartPoint = Shape & {
  /** Distance to the center of the pie, as a share of its radius. */
  explosion?: number;
  marker?: ChartMarker;
};

/** Cells that a part of a chart shows. */
export type ChartReference = {
  /** What the cells had when the file was saved, for the ones that cannot be read. */
  cache: readonly (number | string | undefined)[];
  format?: string;
  formula?: string;
  /** Whether each item is a column, found from the size of the cells if missing. */
  isInColumns?: boolean;
  /** What the cache had for each cell of an item, from the widest level. */
  levels?: readonly (readonly string[])[];
};

/** How a chart in three dimensions is seen. */
export type ChartRelief = {
  backWall: Shape;
  /** As a share of the one that gives square bars. */
  depth: number;
  floor: Shape;
  /** As a share of the width, found from the room if missing. */
  height?: number;
  sideWall: Shape;
  /** Turns of the view, in degrees. */
  turns: { around: number; over: number };
};

export type ChartSeries = Shape & {
  /** The first axis of a scatter chart. */
  categories?: ChartReference;
  explosion?: number;
  /** For the automatic color. */
  index: number;
  /** Whether the negative bubbles are empty. */
  invertsNegatives: boolean;
  isSmooth: boolean;
  labels?: ChartLabels;
  marker: ChartMarker;
  name?: ChartReference;
  /** Labels of some points, undefined for the ones that have none. */
  pointLabels: ReadonlyMap<number, ChartLabels | undefined>;
  points: ReadonlyMap<number, ChartPoint>;
  /** Only for bubbles. */
  sizes?: ChartReference;
  trendLines: readonly TrendLine[];
  values?: ChartReference;
};

export type ChartTitle = {
  font: ChartFont;
  isOverlay: boolean;
  layout?: ChartLayout;
  /** The one that Excel gives by itself if missing. */
  text?: ChartReference;
};

/** A color, or null for nothing. Undefined when the app chooses. */
export type Paint = null | string | undefined;

export type Shape = { fill: Paint; stroke: Stroke };

export type Stroke = {
  color: Paint;
  dash?: readonly number[];
  /** In pixels. */
  width?: number;
};

export type TrendLine = {
  /** How far it goes before the first point and after the last one, in units of the axis. */
  backward: number;
  font: ChartFont;
  format?: string;
  forward: number;
  hasDetermination: boolean;
  hasEquation: boolean;
  /** Where it has to cross the vertical axis. */
  intercept?: number;
  kind:
    | 'exponential'
    | 'linear'
    | 'logarithmic'
    | 'movingAverage'
    | 'polynomial'
    | 'power';
  /** Found from its kind if missing. */
  name?: string;
  /** Of the equation from its usual place, in shares of the size of the chart. */
  offset: { x: number; y: number };
  /** Of a polynomial. */
  order: number;
  /** Number of points of a moving average. */
  period: number;
  stroke: Stroke;
};
