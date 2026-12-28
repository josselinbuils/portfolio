import {
  findAll,
  findChild,
  getText,
  isTrue,
  type XmlNode,
} from '../../file/helpers/xml';
import { type Theme } from '../../types/Theme';
import {
  type Chart,
  type ChartFont,
  type ChartGroup,
  type ChartLabels,
  type ChartLegend,
  type ChartReference,
  type ChartTitle,
  type Shape,
} from '../types';
import { createPalette } from './createPalette';
import {
  findChildren,
  getCachedNumber,
  POINTS_MAX,
  readFormat,
  readRichFont,
  readRichText,
} from './readNode';
import { readShape } from './readShape';

const KINDS: Partial<Record<string, ChartGroup['kind']>> = {
  sunburst: 'sunburst',
  treemap: 'treemap',
};
const LEGEND_POSITIONS: Record<string, ChartLegend['position']> = {
  b: 'bottom',
  l: 'left',
  r: 'right',
  t: 'top',
};
/** By attribute of the format, in the order in which they are written. */
const SHOWN_PARTS = [
  ['seriesName', 'series'],
  ['categoryName', 'category'],
  ['value', 'value'],
] as const;
const LABEL_FONT = { color: '#ffffff', fontSize: 9 };

/** Reads a chart of the format that came with Excel 2016, undefined for the kinds that the app does not draw. */
export function readExtendedChart(
  root: XmlNode,
  theme: Theme,
): Chart | undefined {
  const chart = findChild(root, 'chart');
  const plotArea = findChild(chart, 'plotArea');
  const node = findChildren(
    findChild(plotArea, 'plotAreaRegion'),
    'series',
  ).find(({ attributes }) => !isTrue(attributes.get('hidden')));
  const kind = KINDS[node?.attributes.get('layoutId') ?? ''];
  const dataId = findChild(node, 'dataId')?.attributes.get('val');
  const data = findChildren(findChild(root, 'chartData'), 'data').find(
    ({ attributes }) => attributes.get('id') === dataId,
  );

  if (!node || !kind || !data) {
    return undefined;
  }
  const font = readTexts(findChild(root, 'txPr'), theme, {
    color: theme.colors.dk1,
    fontFamily: theme.fonts.minor,
    fontSize: 10,
  });
  const labels = findChild(node, 'dataLabels');
  const labelFont = { ...font, ...LABEL_FONT };
  const legend = findChild(chart, 'legend');
  const title = findChild(chart, 'title');
  const parentLabels = findChild(
    findChild(node, 'layoutPr'),
    'parentLabelLayout',
  )?.attributes.get('val') as ChartGroup['parentLabels'];

  return {
    ...readShape(findChild(root, 'spPr'), theme),
    axes: new Map(),
    blanks: 'gap',
    font,
    getColor: createPalette(theme, undefined, 1),
    groups: [
      {
        axisIds: [],
        firstAngle: 0,
        gap: 0,
        gapDepth: 0,
        grouping: 'clustered',
        holeSize: 0,
        isFilled: true,
        isHorizontal: false,
        isInDepth: false,
        kind,
        overlap: 0,
        parentLabels: parentLabels ?? 'overlapping',
        series: [
          {
            ...readShape(findChild(node, 'spPr'), theme),
            categories: readDimension(findChild(data, 'strDim')),
            index: 0,
            invertsNegatives: false,
            isSmooth: false,
            labels: readLabels(labels, theme, labelFont),
            marker: { ...readShape(undefined, theme), size: 0 },
            name: readText(findChild(node, 'tx')),
            pointLabels: new Map([
              ...getEntries(labels, 'dataLabelHidden', () => undefined),
              ...getEntries(labels, 'dataLabel', (label) =>
                readLabels(label, theme, labelFont),
              ),
            ]),
            points: new Map(
              getEntries(node, 'dataPt', (point) => readPoint(point, theme)),
            ),
            trendLines: [],
            values: readDimension(findChild(data, 'numDim')),
          },
        ],
        variesColors: false,
      },
    ],
    hasHiddenCells: false,
    isExtended: true,
    legend: legend && {
      font: readTexts(findChild(legend, 'txPr'), theme, font),
      hiddenEntries: new Set(),
      isOverlay: isTrue(legend.attributes.get('overlay')),
      position: LEGEND_POSITIONS[legend.attributes.get('pos') ?? ''] ?? 'right',
    },
    plot: readShape(undefined, theme),
    title: title && readTitle(title, theme, { ...font, fontSize: 14 }),
  };
}

function getEntries<T>(
  node: undefined | XmlNode,
  name: string,
  read: (child: XmlNode) => T,
): [index: number, item: T][] {
  return findChildren(node, name).map((child) => [
    Number(child.attributes.get('idx') ?? 0),
    read(child),
  ]);
}

/** Cells of the categories, whose first level is the closest one to the values, or the ones of the values. */
function readDimension(node: undefined | XmlNode): ChartReference | undefined {
  const formula = findChild(node, 'f');

  if (!node) {
    return undefined;
  }
  const cachedLevels = findChildren(node, 'lvl').toReversed();
  const texts = cachedLevels.map(
    (level) =>
      new Map(
        findChildren(level, 'pt').map((point) => [
          Number(point.attributes.get('idx')),
          getText(point),
        ]),
      ),
  );
  const count = Math.min(
    Math.max(
      0,
      ...cachedLevels.map(({ attributes }) =>
        Number(attributes.get('ptCount') ?? 0),
      ),
    ),
    POINTS_MAX,
  );
  const levels = Array.from({ length: count }, (_, index) =>
    texts.map((level) => level.get(index) ?? ''),
  );

  return {
    cache: levels.map((parts) =>
      node.name === 'numDim'
        ? getCachedNumber(parts[0])
        : parts.filter(Boolean).join(' '),
    ),
    format: cachedLevels.at(0)?.attributes.get('formatCode'),
    ...(formula && {
      formula: getText(formula),
      isInColumns: formula.attributes.get('dir') === 'row',
    }),
    levels,
  };
}

function readLabels(
  node: undefined | XmlNode,
  theme: Theme,
  font: ChartFont,
): ChartLabels | undefined {
  const visibility = findChild(node, 'visibility')?.attributes;
  const shown = SHOWN_PARTS.flatMap(([name, part]) =>
    isTrue(visibility?.get(name)) ? [part] : [],
  );

  return node && shown.length > 0
    ? {
        font: readTexts(findChild(node, 'txPr'), theme, font),
        format: readFormat(node),
        offset: { x: 0, y: 0 },
        position: node.attributes.get('pos'),
        separator: getText(findChild(node, 'separator')) || ', ',
        shown,
      }
    : undefined;
}

function readPoint(node: XmlNode, theme: Theme): Shape {
  return readShape(findChild(node, 'spPr'), theme);
}

/** Written by hand, or the ones of a cell. */
function readText(node: undefined | XmlNode): ChartReference | undefined {
  const data = findChild(node, 'txData');
  const formula = findChild(data, 'f');
  const rich = findChild(node, 'rich');

  if (rich) {
    return { cache: [readRichText(rich)] };
  }
  return (
    data && {
      cache: [getText(findChild(data, 'v'))],
      ...(formula && { formula: getText(formula) }),
    }
  );
}

function readTexts(
  node: undefined | XmlNode,
  theme: Theme,
  font: ChartFont,
): ChartFont {
  return node ? readRichFont(node, theme, font) : font;
}

function readTitle(node: XmlNode, theme: Theme, font: ChartFont): ChartTitle {
  const properties = findChild(node, 'txPr');
  const rich = findChild(findChild(node, 'tx'), 'rich') ?? properties;
  // Excel also writes the text among the properties
  const hasText = rich !== undefined && findAll(rich, 't').length > 0;

  return {
    font: readTexts(rich, theme, font),
    isOverlay: isTrue(node.attributes.get('overlay')),
    text:
      readText(findChild(node, 'tx')) ??
      (hasText ? { cache: [readRichText(rich)] } : undefined),
  };
}
