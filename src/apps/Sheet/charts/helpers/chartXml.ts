import { readTheme } from '../../file/helpers/readTheme';
import { encodeText, type XmlNode } from '../../file/helpers/xml';

export type ChartKind = keyof typeof CHART_KINDS;

export type LegendPosition = keyof typeof LEGEND_POSITIONS;

/** Formulas of the cells of a series. */
export type SeriesFormulas = {
  /** The first axis of a scatter chart. */
  categories?: string;
  hasNumericCategories: boolean;
  name?: string;
  values: string;
};

type KindDetails = {
  element: keyof typeof GROUP_ELEMENTS;
  grouping?: 'clustered' | 'percentStacked' | 'standard' | 'stacked';
  isHorizontal?: boolean;
};

const CHART_XMLNS = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
const DRAWING_XMLNS = 'http://schemas.openxmlformats.org/drawingml/2006/main';

const ACCENT_COUNT = 6;
const BODY_PROPERTIES = '<a:bodyPr/><a:lstStyle/>';
const LINE_COLOR = 'D9D9D9';
const TEXT_COLOR = '595959';

/** The ones that can be chosen, by the name that they have in the app. */
export const CHART_KINDS = {
  '100% stacked area': { element: 'areaChart', grouping: 'percentStacked' },
  '100% stacked bar': {
    element: 'barChart',
    grouping: 'percentStacked',
    isHorizontal: true,
  },
  '100% stacked column': { element: 'barChart', grouping: 'percentStacked' },
  Area: { element: 'areaChart', grouping: 'standard' },
  Bar: { element: 'barChart', grouping: 'clustered', isHorizontal: true },
  Column: { element: 'barChart', grouping: 'clustered' },
  Doughnut: { element: 'doughnutChart' },
  Line: { element: 'lineChart', grouping: 'standard' },
  Pie: { element: 'pieChart' },
  Scatter: { element: 'scatterChart' },
  'Stacked area': { element: 'areaChart', grouping: 'stacked' },
  'Stacked bar': {
    element: 'barChart',
    grouping: 'stacked',
    isHorizontal: true,
  },
  'Stacked column': { element: 'barChart', grouping: 'stacked' },
  'Stacked line': { element: 'lineChart', grouping: 'stacked' },
} satisfies Record<string, KindDetails>;

/** Order of their children that the format wants. */
const GROUP_ELEMENTS = {
  areaChart: ['grouping', 'varyColors', 'ser', 'dLbls', 'dropLines', 'axId'],
  barChart: [
    'barDir',
    'grouping',
    'varyColors',
    'ser',
    'dLbls',
    'gapWidth',
    'overlap',
    'serLines',
    'axId',
  ],
  doughnutChart: ['varyColors', 'ser', 'dLbls', 'firstSliceAng', 'holeSize'],
  lineChart: [
    'grouping',
    'varyColors',
    'ser',
    'dLbls',
    'dropLines',
    'hiLowLines',
    'upDownBars',
    'marker',
    'axId',
  ],
  pieChart: ['varyColors', 'ser', 'dLbls', 'firstSliceAng'],
  scatterChart: ['scatterStyle', 'varyColors', 'ser', 'dLbls', 'axId'],
};

/** In the words of the format. */
export const LEGEND_POSITIONS = {
  Bottom: 'b',
  Left: 'l',
  None: undefined,
  Right: 'r',
  Top: 't',
};

const DEFAULT_AXIS_IDS = ['500000001', '500000002'];

/** Of a scatter chart, or of categories and values. */
export function createAxes(kind: ChartKind): string {
  const { element, isHorizontal } = getKindDetails(kind);
  const isScatter = element === 'scatterChart';
  const [firstId, secondId] = DEFAULT_AXIS_IDS;
  const line = `<c:spPr><a:ln w="9525">${createFill(LINE_COLOR)}</a:ln></c:spPr>`;
  const createAxis = (
    name: string,
    id: string,
    otherId: string,
    position: string,
    hasGridLines: boolean,
    end: string,
  ): string =>
    `<c:${name}><c:axId val="${id}"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${position}"/>${
      hasGridLines ? `<c:majorGridlines>${line}</c:majorGridlines>` : ''
    }<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>${line}<c:crossAx val="${otherId}"/><c:crosses val="autoZero"/>${end}</c:${name}>`;

  return (
    createAxis(
      isScatter ? 'valAx' : 'catAx',
      firstId,
      secondId,
      isHorizontal ? 'l' : 'b',
      isScatter,
      getAxisEnd(isScatter ? 'valAx' : 'catAx', isScatter),
    ) +
    createAxis(
      'valAx',
      secondId,
      firstId,
      isHorizontal ? 'b' : 'l',
      true,
      getAxisEnd('valAx', isScatter),
    )
  );
}

/** A whole part, whose fonts and lines are the ones that Excel gives. */
export function createChart(
  kind: ChartKind,
  series: readonly SeriesFormulas[],
  hasTheme: boolean,
): string {
  const seriesXml = series
    .map((item, index) => createSeries(kind, item, index, hasTheme))
    .join('');
  const hasLegend = series.length > 1 || isRound(kind);
  // Then it is the name of the series, whatever it becomes
  const hasTitle = series.length === 1 && series[0].name !== undefined;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="${CHART_XMLNS}" xmlns:a="${DRAWING_XMLNS}"><c:roundedCorners val="0"/><c:chart>${
    hasTitle ? createTitle() : ''
  }<c:autoTitleDeleted val="${hasTitle ? 0 : 1}"/><c:plotArea><c:layout/>${createGroup(kind, seriesXml)}${
    isRound(kind) ? '' : createAxes(kind)
  }</c:plotArea>${
    hasLegend ? createLegend('Bottom') : ''
  }<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${createFill('FFFFFF')}<a:ln w="9525">${createFill(LINE_COLOR)}</a:ln></c:spPr><c:txPr>${BODY_PROPERTIES}<a:p><a:pPr><a:defRPr sz="900">${createFill(TEXT_COLOR)}</a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr></c:chartSpace>`;
}

/** Element with the series of a chart, which keeps what it can of the one that it replaces. */
export function createGroup(
  kind: ChartKind,
  seriesXml: string,
  oldChildren: Partial<Record<string, string>> = {},
  axisIds: readonly string[] = DEFAULT_AXIS_IDS,
): string {
  const { element, grouping, isHorizontal } = getKindDetails(kind);
  const isStacked = grouping === 'percentStacked' || grouping === 'stacked';
  const setChildren: Partial<Record<string, string>> = {
    axId: axisIds.map((id) => `<c:axId val="${id}"/>`).join(''),
    barDir: `<c:barDir val="${isHorizontal ? 'bar' : 'col'}"/>`,
    gapWidth: oldChildren.gapWidth ?? '<c:gapWidth val="100"/>',
    grouping: `<c:grouping val="${grouping}"/>`,
    holeSize: oldChildren.holeSize ?? '<c:holeSize val="60"/>',
    marker: '<c:marker val="1"/>',
    overlap: isStacked
      ? '<c:overlap val="100"/>'
      : oldChildren.overlap?.includes('"100"')
        ? ''
        : oldChildren.overlap,
    scatterStyle: '<c:scatterStyle val="lineMarker"/>',
    ser: seriesXml,
    varyColors: `<c:varyColors val="${isRound(kind) ? 1 : 0}"/>`,
  };

  return `<c:${element}>${GROUP_ELEMENTS[element]
    .map((name) =>
      name in setChildren ? setChildren[name] : oldChildren[name],
    )
    .join('')}</c:${element}>`;
}

export function createLegend(position: LegendPosition): string {
  const value = LEGEND_POSITIONS[position];

  return value
    ? `<c:legend><c:legendPos val="${value}"/><c:overlay val="0"/></c:legend>`
    : '';
}

/** Cells that a part of a series shows. */
export function createReference(
  name: string,
  formula: string | undefined,
  isNumeric: boolean,
): string {
  const type = isNumeric ? 'numRef' : 'strRef';

  return formula === undefined
    ? ''
    : `<c:${name}><c:${type}><c:f>${encodeText(formula)}</c:f></c:${type}></c:${name}>`;
}

export function createSeries(
  kind: ChartKind,
  { categories, hasNumericCategories, name, values }: SeriesFormulas,
  index: number,
  hasTheme: boolean,
): string {
  const color = `accent${(index % ACCENT_COUNT) + 1}`;
  const { element } = getKindDetails(kind);
  const [categoryName, valueName] = getDataNames(element);

  return `<c:ser><c:idx val="${index}"/><c:order val="${index}"/>${createReference('tx', name, false)}${createSeriesShape(
    kind,
    hasTheme
      ? `<a:solidFill><a:schemeClr val="${color}"/></a:solidFill>`
      : createFill(readTheme().colors[color].slice(1).toUpperCase()),
  )}${createReference(categoryName, categories, hasNumericCategories)}${createReference(valueName, values, true)}${
    element === 'lineChart' || element === 'scatterChart'
      ? '<c:smooth val="0"/>'
      : ''
  }</c:ser>`;
}

/** Look of a series from its color, with what comes just after in the format. */
export function createSeriesShape(kind: ChartKind, fill: string): string {
  switch (getKindDetails(kind).element) {
    case 'areaChart':
      return `<c:spPr>${fill}</c:spPr>`;
    case 'barChart':
      return `<c:spPr>${fill}</c:spPr><c:invertIfNegative val="0"/>`;
    case 'doughnutChart':
    case 'pieChart':
      // Each slice has its own color
      return `<c:spPr><a:ln w="19050">${createFill('FFFFFF')}</a:ln></c:spPr>`;
    case 'lineChart':
      return `<c:spPr><a:ln w="28575" cap="rnd">${fill}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>`;
    case 'scatterChart':
      return `<c:spPr><a:ln w="19050"><a:noFill/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="5"/><c:spPr>${fill}<a:ln w="9525">${fill}</a:ln></c:spPr></c:marker>`;
  }
}

/** Excel finds the text by itself if there is none. */
export function createTitle(text?: string): string {
  const paragraphProperties = `<a:pPr><a:defRPr sz="1400" b="0">${createFill(TEXT_COLOR)}</a:defRPr></a:pPr>`;

  return text === undefined
    ? `<c:title><c:overlay val="0"/><c:txPr>${BODY_PROPERTIES}<a:p>${paragraphProperties}<a:endParaRPr lang="en-US"/></a:p></c:txPr></c:title>`
    : `<c:title>${createTitleText(
        text,
        paragraphProperties,
        `<a:rPr lang="en-US" sz="1400" b="0">${createFill(TEXT_COLOR)}</a:rPr>`,
      )}<c:overlay val="0"/></c:title>`;
}

export function createTitleText(
  text: string,
  paragraphProperties: string,
  runProperties: string,
  bodyProperties = BODY_PROPERTIES,
): string {
  return `<c:tx><c:rich>${bodyProperties}${text
    .split('\n')
    .map(
      (line) =>
        `<a:p>${paragraphProperties}<a:r>${runProperties}<a:t>${encodeText(line)}</a:t></a:r></a:p>`,
    )
    .join('')}</c:rich></c:tx>`;
}

/** What ends an axis, depending on its type. */
export function getAxisEnd(name: 'catAx' | 'valAx', isScatter: boolean) {
  return name === 'catAx'
    ? '<c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/>'
    : `<c:crossBetween val="${isScatter ? 'midCat' : 'between'}"/>`;
}

/** Names of the elements of the categories and of the values. */
export function getDataNames(element: string): [string, string] {
  return element === 'scatterChart' ? ['xVal', 'yVal'] : ['cat', 'val'];
}

export function getKindDetails(kind: ChartKind): KindDetails {
  return CHART_KINDS[kind];
}

/** Whether it has no axis. */
export function isRound(kind: ChartKind): boolean {
  return kind === 'Doughnut' || kind === 'Pie';
}

/** With the prefix that a file gives to the elements of its charts. */
export function setPrefix(xml: string, { prefix }: XmlNode): string {
  return prefix === 'c:' ? xml : xml.replaceAll(/(<\/?)c:/g, `$1${prefix}`);
}

function createFill(color: string): string {
  return `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
}
