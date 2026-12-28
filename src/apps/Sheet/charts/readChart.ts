import { readTheme } from '../file/helpers/readTheme';
import {
  findAll,
  findChild,
  getText,
  parseXml,
  type XmlNode,
} from '../file/helpers/xml';
import { type Theme } from '../types/Theme';
import { type SheetChart } from '../types/Workbook';
import { createPalette } from './helpers/createPalette';
import { readExtendedChart } from './helpers/readExtendedChart';
import {
  findChildren,
  getCachedNumber,
  getNumber,
  getValue,
  isOn,
  POINTS_MAX,
  readFormat,
  readOffset,
  readRichFont,
  readRichText,
  readTextFont,
} from './helpers/readNode';
import { readRelief } from './helpers/readRelief';
import { readShape } from './helpers/readShape';
import { readTrendLine } from './helpers/readTrendLine';
import {
  type Chart,
  type ChartAxis,
  type ChartFont,
  type ChartGroup,
  type ChartLabels,
  type ChartLayout,
  type ChartLegend,
  type ChartMarker,
  type ChartPoint,
  type ChartReference,
  type ChartSeries,
  type ChartTitle,
  type Stroke,
} from './types';

const KINDS: Record<string, ChartGroup['kind']> = {
  area3DChart: 'area',
  areaChart: 'area',
  bar3DChart: 'bar',
  barChart: 'bar',
  bubbleChart: 'bubble',
  doughnutChart: 'doughnut',
  line3DChart: 'line',
  lineChart: 'line',
  pie3DChart: 'pie',
  pieChart: 'pie',
  radarChart: 'radar',
  scatterChart: 'scatter',
  stockChart: 'line',
  surface3DChart: 'surface',
  surfaceChart: 'surface',
};
const DEFAULT_THEME = readTheme();
const POINTS_TO_PIXELS = 4 / 3;
const LEGEND_POSITIONS: Record<string, ChartLegend['position']> = {
  b: 'bottom',
  l: 'left',
  t: 'top',
};
/** By flag of the format, in the order in which they are written. */
const SHOWN_PARTS = [
  ['showSerName', 'series'],
  ['showCatName', 'category'],
  ['showVal', 'value'],
  ['showPercent', 'percent'],
  ['showBubbleSize', 'size'],
] as const;

const charts = new WeakMap<SheetChart, { chart?: Chart }>();

/** Groups of series of a chart, such as the bars and the lines of a combination. */
export function findGroups(plotArea: XmlNode | undefined): XmlNode[] {
  return plotArea?.children.filter(({ name }) => name.endsWith('Chart')) ?? [];
}

/** Undefined for the kinds that the app does not draw. */
export function readChart(
  sheetChart: SheetChart,
  theme: Theme = DEFAULT_THEME,
): Chart | undefined {
  let result = charts.get(sheetChart);

  if (!result) {
    try {
      result = { chart: parseChart(sheetChart.source, theme) };
    } catch {
      result = {};
    }
    charts.set(sheetChart, result);
  }
  return result.chart;
}

function getExplosion(node: XmlNode): number | undefined {
  const explosion = getNumber(node, 'explosion');

  return explosion === undefined ? undefined : explosion / 100;
}

function parseChart(source: string, theme: Theme): Chart | undefined {
  const root = parseXml(source);

  if (findChild(root, 'chartData')) {
    return readExtendedChart(root, theme);
  }
  const node = findChild(root, 'chart');
  const plotArea = findChild(node, 'plotArea');
  const groups = findGroups(plotArea);

  if (groups.length === 0 || groups.some(({ name }) => !(name in KINDS))) {
    return undefined;
  }
  const font = readTextFont(findChild(root, 'txPr'), theme, {
    color: theme.colors.dk1,
    fontFamily: theme.fonts.minor,
    fontSize: 10,
  });
  const plotShape = findChild(plotArea, 'spPr');
  const title = findChild(node, 'title');
  const legend = findChild(node, 'legend');
  const blanks = getValue(node, 'dispBlanksAs');
  const allSeries = groups.flatMap((group) => findChildren(group, 'ser'));
  const titleFont = { ...font, fontSize: font.fontSize * 1.8, isBold: true };
  // Excel names by itself a chart that has a single named series
  const automaticTitle =
    allSeries.length === 1 &&
    findChild(allSeries[0], 'tx') &&
    !isOn(node, 'autoTitleDeleted')
      ? { font: titleFont, isOverlay: false }
      : undefined;

  return {
    ...readShape(findChild(root, 'spPr'), theme),
    axes: new Map(
      (plotArea?.children ?? [])
        .filter(({ name }) => name.endsWith('Ax'))
        .map((axis) => [
          getValue(axis, 'axId') ?? '',
          readAxis(axis, theme, font),
        ]),
    ),
    blanks: blanks === 'span' || blanks === 'zero' ? blanks : 'gap',
    font,
    getColor: createPalette(theme, readStyle(root), allSeries.length),
    groups: groups.map((group) => readGroup(group, theme, font)),
    hasHiddenCells: !isOn(node, 'plotVisOnly', true),
    legend: legend && readLegend(legend, theme, font),
    plot: {
      ...readShape(plotShape, theme),
      layout: readLayout(plotArea),
    },
    relief: node && readRelief(node, groups, theme),
    title: title ? readTitle(title, theme, titleFont) : automaticTitle,
  };
}

function readAxis(node: XmlNode, theme: Theme, font: ChartFont): ChartAxis {
  const scaling = findChild(node, 'scaling');
  const crossing = getValue(node, 'crosses');
  const gridLine = findChild(node, 'majorGridlines');
  const isDate = node.name === 'dateAx';
  const isValue = node.name === 'valAx';
  const labelPosition = getValue(node, 'tickLblPos') ?? 'nextTo';
  const position = getValue(node, 'axPos') ?? 'b';
  const rotation = Number(
    findChild(findChild(node, 'txPr'), 'bodyPr')?.attributes.get('rot') ?? NaN,
  );
  const tickMark = getValue(node, 'majorTickMark') ?? 'cross';
  const title = findChild(node, 'title');

  return {
    crossId: getValue(node, 'crossAx') ?? '',
    crossing:
      getNumber(node, 'crossesAt') ??
      (crossing === 'max' || crossing === 'min' ? crossing : 'auto'),
    dateUnit: isDate
      ? ((getValue(node, 'baseTimeUnit') as ChartAxis['dateUnit']) ?? 'auto')
      : undefined,
    font: readTextFont(findChild(node, 'txPr'), theme, font),
    format: readFormat(node),
    gridLine: gridLine && readShape(findChild(gridLine, 'spPr'), theme).stroke,
    hasMiddlePoints: getValue(node, 'crossBetween') !== 'midCat',
    isDeleted: isOn(node, 'delete'),
    isDepth: node.name === 'serAx',
    isHorizontal: position === 'b' || position === 't',
    isReversed: getValue(scaling, 'orientation') === 'maxMin',
    isValue,
    labelPosition: labelPosition as ChartAxis['labelPosition'],
    labelStep: getNumber(node, 'tickLblSkip'),
    line: readShape(findChild(node, 'spPr'), theme).stroke,
    logBase: getNumber(scaling, 'logBase'),
    max: getNumber(scaling, 'max'),
    min: getNumber(scaling, 'min'),
    // Out of the possible angles when it is automatic
    rotation: Math.abs(rotation) <= 5_400_000 ? rotation / 60_000 : undefined,
    step: getNumber(node, 'majorUnit'),
    tickMark: tickMark as ChartAxis['tickMark'],
    title: title && readTitle(title, theme, { ...font, isBold: true }),
  };
}

function readGroup(node: XmlNode, theme: Theme, font: ChartFont): ChartGroup {
  const kind = KINDS[node.name];
  const grouping = getValue(node, 'grouping');
  const isPie = kind === 'pie' || kind === 'doughnut';
  const labels = readLabels(findChild(node, 'dLbls'), theme, font);
  const series = findChildren(node, 'ser');
  const radarStyle = getValue(node, 'radarStyle');
  // The lines only have marks when their group does, unless they are in relief
  const hasMarkers =
    kind === 'scatter' ||
    node.name === 'stockChart' ||
    radarStyle === 'marker' ||
    (node.name === 'lineChart' && isOn(node, 'marker'));
  const isStacked = grouping === 'percentStacked' || grouping === 'stacked';
  const isInRelief = node.name.includes('3D');
  const readLine = (name: string): Stroke | undefined => {
    const line = findChild(node, name);

    return line && readShape(findChild(line, 'spPr'), theme).stroke;
  };
  const upDownBars = findChild(node, 'upDownBars');

  return {
    axisIds: findChildren(node, 'axId').map(
      ({ attributes }) => attributes.get('val') ?? '',
    ),
    bands: new Map(
      findChildren(findChild(node, 'bandFmts'), 'bandFmt').map((band) => [
        getNumber(band, 'idx') ?? 0,
        readShape(findChild(band, 'spPr'), theme),
      ]),
    ),
    bubbles: {
      areNegativesShown: isOn(node, 'showNegBubbles'),
      areWidths: getValue(node, 'sizeRepresents') === 'w',
      scale: (getNumber(node, 'bubbleScale') ?? 100) / 100,
    },
    dropLine: readLine('dropLines'),
    firstAngle: getNumber(node, 'firstSliceAng') ?? 0,
    gap: (getNumber(node, 'gapWidth') ?? 150) / 100,
    gapDepth: (getNumber(node, 'gapDepth') ?? 150) / 100,
    grouping: isStacked ? grouping : 'clustered',
    highLowLine: readLine('hiLowLines'),
    holeSize: (getNumber(node, 'holeSize') ?? 50) / 100,
    // The lines in relief are ribbons
    isFilled: radarStyle === 'filled' || node.name === 'line3DChart',
    isHorizontal: getValue(node, 'barDir') === 'bar',
    isInDepth:
      isInRelief && (grouping === 'standard' || (!grouping && kind !== 'bar')),
    isWireframe: isOn(node, 'wireframe'),
    kind,
    overlap:
      (getNumber(node, 'overlap') ??
        // The bars in relief have none, and are always over each other
        (isInRelief && isStacked ? 100 : 0)) / 100,
    series: series.map((item) =>
      readSeries(item, theme, font, {
        hasMarkers,
        // Excel has none over series that are on each other
        hasTrendLines: !isStacked && !isInRelief,
        labels,
      }),
    ),
    upDownBars: upDownBars && {
      down: readShape(
        findChild(findChild(upDownBars, 'downBars'), 'spPr'),
        theme,
      ),
      gap: (getNumber(upDownBars, 'gapWidth') ?? 150) / 100,
      up: readShape(findChild(findChild(upDownBars, 'upBars'), 'spPr'), theme),
    },
    variesColors:
      (isPie || (kind === 'bar' && series.length === 1)) &&
      isOn(node, 'varyColors', isPie),
  };
}

function readLabels(
  node: undefined | XmlNode,
  theme: Theme,
  font: ChartFont,
): ChartLabels | undefined {
  const shown = SHOWN_PARTS.flatMap(([name, part]) =>
    isOn(node, name) ? [part] : [],
  );
  const rich = findChild(findChild(node, 'tx'), 'rich');

  if (!node || isOn(node, 'delete') || (shown.length === 0 && !rich)) {
    return undefined;
  }
  return {
    font: rich
      ? readRichFont(rich, theme, font)
      : readTextFont(findChild(node, 'txPr'), theme, font),
    format: readFormat(node),
    offset: readOffset(node),
    position: getValue(node, 'dLblPos'),
    separator: getText(findChild(node, 'separator')) || ', ',
    shown,
    // The fields give the current values
    text:
      rich && findAll(rich, 'fld').length === 0
        ? readRichText(rich)
        : undefined,
  };
}

function readLayout(node: undefined | XmlNode): ChartLayout | undefined {
  const layout = findChild(findChild(node, 'layout'), 'manualLayout');
  const x = getNumber(layout, 'x');
  const y = getNumber(layout, 'y');

  // Without the edge mode, it is a distance to the automatic place
  if (
    x === undefined ||
    y === undefined ||
    getValue(layout, 'xMode') !== 'edge' ||
    getValue(layout, 'yMode') !== 'edge'
  ) {
    return undefined;
  }
  return {
    height: getNumber(layout, 'h'),
    isInner: getValue(layout, 'layoutTarget') === 'inner',
    width: getNumber(layout, 'w'),
    x,
    y,
  };
}

function readLegend(node: XmlNode, theme: Theme, font: ChartFont): ChartLegend {
  return {
    font: readTextFont(findChild(node, 'txPr'), theme, font),
    hiddenEntries: new Set(
      findChildren(node, 'legendEntry')
        .filter((entry) => isOn(entry, 'delete'))
        .map((entry) => getNumber(entry, 'idx') ?? 0),
    ),
    isOverlay: isOn(node, 'overlay'),
    layout: readLayout(node),
    position: LEGEND_POSITIONS[getValue(node, 'legendPos') ?? ''] ?? 'right',
  };
}

function readMarker(
  node: undefined | XmlNode,
  theme: Theme,
  hasMarkers: boolean,
): ChartMarker {
  const symbol = getValue(node, 'symbol');

  return {
    ...readShape(findChild(node, 'spPr'), theme),
    size: (getNumber(node, 'size') ?? 5) * POINTS_TO_PIXELS,
    symbol:
      symbol === 'auto'
        ? undefined
        : (symbol ?? (hasMarkers ? undefined : 'none')),
  };
}

function readPoint(
  node: XmlNode,
  theme: Theme,
  hasMarkers: boolean,
): ChartPoint {
  const marker = findChild(node, 'marker');

  return {
    ...readShape(findChild(node, 'spPr'), theme),
    explosion: getExplosion(node),
    marker: marker && readMarker(marker, theme, hasMarkers),
  };
}

function readReference(node: undefined | XmlNode): ChartReference | undefined {
  const content = node?.children.find(({ name }) => name !== 'extLst');

  if (!content) {
    return undefined;
  }
  if (content.name === 'v') {
    return { cache: [getText(content)] };
  }
  if (content.name === 'rich') {
    return { cache: [readRichText(content)] };
  }
  const data =
    content.children.find(({ name }) => name.endsWith('Cache')) ?? content;
  const isNumeric = content.name.startsWith('num');
  const formula = findChild(content, 'f');
  // The levels of the labels go from the closest one to the axis
  const levels = findChildren(data, 'lvl');
  const cache: (number | string | undefined)[] = Array.from({
    length: Math.min(getNumber(data, 'ptCount') ?? 0, POINTS_MAX),
  });

  (levels.length > 0 ? levels.toReversed() : [data]).forEach((level) => {
    findChildren(level, 'pt').forEach((point) => {
      const index = Number(point.attributes.get('idx'));
      const text = getText(findChild(point, 'v'));

      if (index < POINTS_MAX) {
        cache[index] = isNumeric
          ? getCachedNumber(text)
          : cache[index] === undefined
            ? text
            : `${cache[index]} ${text}`;
      }
    });
  });
  return {
    cache,
    format: getText(findChild(data, 'formatCode')) || undefined,
    ...(formula && { formula: getText(formula) }),
  };
}

function readSeries(
  node: XmlNode,
  theme: Theme,
  font: ChartFont,
  {
    hasMarkers,
    hasTrendLines,
    labels,
  }: {
    hasMarkers: boolean;
    hasTrendLines: boolean;
    labels: ChartLabels | undefined;
  },
): ChartSeries {
  const labelsNode = findChild(node, 'dLbls');
  const ownLabels = labelsNode ? readLabels(labelsNode, theme, font) : labels;

  return {
    ...readShape(findChild(node, 'spPr'), theme),
    categories: readReference(
      findChild(node, 'cat') ?? findChild(node, 'xVal'),
    ),
    explosion: getExplosion(node),
    index: getNumber(node, 'idx') ?? 0,
    invertsNegatives: isOn(node, 'invertIfNegative'),
    isSmooth: isOn(node, 'smooth'),
    labels: ownLabels,
    marker: readMarker(findChild(node, 'marker'), theme, hasMarkers),
    name: readReference(findChild(node, 'tx')),
    pointLabels: new Map(
      findChildren(labelsNode, 'dLbl').map((label) => [
        getNumber(label, 'idx') ?? 0,
        readLabels(label, theme, ownLabels?.font ?? font),
      ]),
    ),
    points: new Map(
      findChildren(node, 'dPt').map((point) => [
        getNumber(point, 'idx') ?? 0,
        readPoint(point, theme, hasMarkers),
      ]),
    ),
    sizes: readReference(findChild(node, 'bubbleSize')),
    trendLines: hasTrendLines
      ? findChildren(node, 'trendline').map((line) =>
          readTrendLine(line, theme, font),
        )
      : [],
    values: readReference(findChild(node, 'val') ?? findChild(node, 'yVal')),
  };
}

/** Number of the combination of colors, such as 2, which can be written as 102. */
function readStyle(root: XmlNode): number | undefined {
  const value = findAll(root, 'style').at(0)?.attributes.get('val');

  return value === undefined ? undefined : Number(value) % 100;
}

function readTitle(node: XmlNode, theme: Theme, font: ChartFont): ChartTitle {
  const text = findChild(node, 'tx');
  const rich = findChild(text, 'rich');

  return {
    font: rich
      ? readRichFont(rich, theme, font)
      : readTextFont(findChild(node, 'txPr'), theme, font),
    isOverlay: isOn(node, 'overlay'),
    layout: readLayout(node),
    text: readReference(text),
  };
}
