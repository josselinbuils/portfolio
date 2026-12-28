import { setChild } from '../file/helpers/elements';
import {
  editXml,
  findAll,
  findChild,
  getText,
  getXml,
  parseXml,
  updateTag,
  type XmlEdit,
  type XmlNode,
} from '../file/helpers/xml';
import {
  CHART_KINDS,
  type ChartKind,
  createAxes,
  createGroup,
  createLegend,
  createReference,
  createSeries,
  createSeriesShape,
  createTitle,
  createTitleText,
  getAxisEnd,
  getDataNames,
  getKindDetails,
  isRound,
  LEGEND_POSITIONS,
  type LegendPosition,
  type SeriesFormulas,
  setPrefix,
} from './helpers/chartXml';
import { findGroups } from './readChart';

const DRAWING_XMLNS = 'http://schemas.openxmlformats.org/drawingml/2006/main';

/** Children that all the types of axes have, in the order of the format. */
const AXIS_ELEMENTS = [
  'axId',
  'scaling',
  'delete',
  'axPos',
  'majorGridlines',
  'minorGridlines',
  'title',
  'numFmt',
  'majorTickMark',
  'minorTickMark',
  'tickLblPos',
  'spPr',
  'txPr',
  'crossAx',
  'crosses',
  'crossesAt',
];
const CHART_ELEMENTS = [
  'title',
  'autoTitleDeleted',
  'pivotFmts',
  'view3D',
  'floor',
  'sideWall',
  'backWall',
  'plotArea',
  'legend',
  'plotVisOnly',
  'dispBlanksAs',
  'showDLblsOverMax',
  'extLst',
];
/** Only the start of a series, which all the kinds have. */
const SERIES_ELEMENTS = [
  'idx',
  'order',
  'tx',
  'spPr',
  'invertIfNegative',
  'pictureOptions',
  'explosion',
  'marker',
  'dPt',
  'dLbls',
  'trendline',
  'errBars',
  'cat',
  'xVal',
  'val',
  'yVal',
  'smooth',
  'shape',
  'extLst',
];
/** The ones that are drawn but that cannot be chosen, by element. */
const OTHER_KINDS: Partial<Record<string, string>> = {
  bubbleChart: 'Bubble',
  radarChart: 'Radar',
  stockChart: 'Stock',
  surface3DChart: 'Surface',
  surfaceChart: 'Surface',
};
const RELIEF_ELEMENTS = ['backWall', 'floor', 'sideWall', 'view3D'];

/** Undefined for the kinds that cannot be chosen, such as a combination. */
export function getKind(source: string): ChartKind | undefined {
  const groups = findGroups(findPlotArea(parseXml(source)));
  const [group] = groups;

  return groups.length === 1
    ? (Object.keys(CHART_KINDS) as ChartKind[]).find((kind) => {
        const {
          element,
          grouping,
          isHorizontal = false,
        } = getKindDetails(kind);
        const groupingValue = getValue(group, 'grouping') ?? 'standard';

        return (
          element === group.name.replace('3D', '') &&
          (grouping === undefined ||
            grouping === groupingValue ||
            // The bars without a grouping are side by side
            (grouping === 'clustered' && groupingValue === 'standard')) &&
          isHorizontal === (getValue(group, 'barDir') === 'bar')
        );
      })
    : undefined;
}

/** Name of a kind whose series are not made like the ones of the kinds that can be chosen. */
export function getOtherKind(source: string): string | undefined {
  return findGroups(findPlotArea(parseXml(source)))
    .map(({ name }) => OTHER_KINDS[name])
    .find(Boolean);
}

/** Keeps the texts, the colors and the axes. */
export function setKind(
  source: string,
  kind: ChartKind,
  hasTheme: boolean,
): string {
  const root = parseXml(source);
  const chart = findChild(root, 'chart');
  const plotArea = findChild(chart, 'plotArea');
  const groups = findGroups(plotArea);

  if (!chart || !plotArea || groups.length === 0 || getKind(source) === kind) {
    return source;
  }
  const { element, grouping, isHorizontal = false } = getKindDetails(kind);
  const hasTrendLines = !isRound(kind) && !grouping?.includes('tacked');
  const [firstGroup] = groups;
  const isSameElement =
    groups.length === 1 && firstGroup.name.replace('3D', '') === element;
  const axes = isRound(kind)
    ? []
    : convertAxes(
        plotArea,
        firstGroup,
        element === 'scatterChart',
        isHorizontal,
      );
  const series = groups.flatMap((group) =>
    findSeries(group).map((item) =>
      isSameElement
        ? getSeriesXml(item, hasTrendLines)
        : convertSeries(item, kind, hasTheme, hasTrendLines, root),
    ),
  );
  const oldChildren = Object.fromEntries(
    firstGroup.children
      // The lines and the bars of a stock chart would hide the new series
      .filter(() => firstGroup.name !== 'stockChart')
      .map((child) => [
        child.name,
        child.name === 'dLbls' ? getLabelsXml(child) : getXml(child),
      ]),
  );
  const text = setPrefix(
    createGroup(
      kind,
      series.join(''),
      oldChildren,
      axes.length > 0 ? axes.map(({ id }) => id) : undefined,
    ) +
      (axes.length > 0
        ? axes.map(({ xml }) => xml).join('')
        : isRound(kind)
          ? ''
          : createAxes(kind)),
    root,
  );
  const rest = plotArea.children.filter(
    ({ name }) =>
      name === 'spPr' ||
      name === 'extLst' ||
      (name === 'layout' && isSameElement),
  );
  const [layout, others] = [
    rest.filter(({ name }) => name === 'layout'),
    rest.filter(({ name }) => name !== 'layout'),
  ].map((nodes) => nodes.map(getXml).join(''));

  return finish(source, [
    {
      end: plotArea.contentEnd,
      start: plotArea.contentStart,
      text: layout + text + others,
    },
    ...chart.children
      .filter(({ name }) => RELIEF_ELEMENTS.includes(name))
      .map(({ end, start }) => ({ end, start, text: '' })),
  ]);
}

export function setLegend(source: string, position: LegendPosition): string {
  const root = parseXml(source);
  const chart = findChild(root, 'chart');
  const legend = findChild(chart, 'legend');
  const oldPosition = findChild(legend, 'legendPos');
  const value = LEGEND_POSITIONS[position];

  if (!chart) {
    return source;
  }
  if (!legend || !oldPosition || !value) {
    return finish(source, [
      setChild(
        chart,
        CHART_ELEMENTS,
        'legend',
        setPrefix(createLegend(position), root),
      ),
    ]);
  }
  return finish(source, [
    updateTag(oldPosition, [['val', value]]),
    // It was for the previous position
    ...legend.children
      .filter(({ name }) => name === 'layout')
      .map(({ end, start }) => ({ end, start, text: '' })),
  ]);
}

/** Changes the cells that a chart shows, and adds or removes series if there are not as many. */
export function setSeries(
  source: string,
  series: readonly SeriesFormulas[],
  hasTheme: boolean,
): string {
  const root = parseXml(source);
  const plotArea = findPlotArea(root);
  const groups = findGroups(plotArea);
  const oldSeries = groups.flatMap((group) =>
    findSeries(group).map((node) => ({ group, node })),
  );
  const [firstGroup] = groups;

  if (!plotArea || groups.length === 0 || getOtherKind(source)) {
    return source;
  }
  const newSeries = series.slice(oldSeries.length);
  const nextIndex =
    Math.max(
      -1,
      ...oldSeries.flatMap(({ node }) =>
        ['idx', 'order'].map((name) => Number(getValue(node, name) ?? 0)),
      ),
    ) + 1;
  const kind =
    (Object.keys(CHART_KINDS) as ChartKind[]).find(
      (item) =>
        getKindDetails(item).element === firstGroup.name.replace('3D', ''),
    ) ?? 'Column';
  const start =
    findSeries(firstGroup).at(-1)?.end ??
    firstGroup.children.find(
      ({ name }) =>
        !['barDir', 'grouping', 'scatterStyle', 'varyColors'].includes(name),
    )?.start ??
    firstGroup.contentEnd;
  const emptyGroups = groups.filter(
    (group) =>
      group !== firstGroup &&
      oldSeries.every(
        (item, index) => item.group !== group || index >= series.length,
      ),
  );
  const usedAxisIds = groups
    .filter((group) => !emptyGroups.includes(group))
    .flatMap(getAxisIds);
  const title = findChild(findChild(root, 'chart'), 'title');
  const removedNodes = [
    // It was the name of the only series
    ...(title && !findChild(title, 'tx') && series.length > 1 ? [title] : []),
    ...emptyGroups,
    ...oldSeries
      .slice(series.length)
      .filter(({ group }) => !emptyGroups.includes(group))
      .map(({ node }) => node),
    ...plotArea.children.filter(
      (node) =>
        emptyGroups.length > 0 &&
        node.name.endsWith('Ax') &&
        !usedAxisIds.includes(getValue(node, 'axId') ?? ''),
    ),
  ];

  return finish(source, [
    ...oldSeries
      .slice(0, series.length)
      .flatMap(({ group, node }, index) =>
        updateSeries(node, group, series[index], root),
      ),
    ...removedNodes.map((node) => ({ ...node, text: '' })),
    ...(newSeries.length > 0
      ? [
          {
            end: start,
            start,
            text: setPrefix(
              newSeries
                .map((item, index) =>
                  createSeries(kind, item, nextIndex + index, hasTheme),
                )
                .join(''),
              root,
            ),
          },
        ]
      : []),
  ]);
}

/** Without any text, the chart has no title. */
export function setTitle(source: string, text: string): string {
  const root = parseXml(source);
  const chart = findChild(root, 'chart');
  const title = findChild(chart, 'title');

  if (!chart) {
    return source;
  }
  const edits: XmlEdit[] = [
    setChild(
      chart,
      CHART_ELEMENTS,
      'autoTitleDeleted',
      setPrefix(`<c:autoTitleDeleted val="${text ? 0 : 1}"/>`, root),
    ),
  ];

  if (!title || !text) {
    edits.unshift(
      setChild(
        chart,
        CHART_ELEMENTS,
        'title',
        text ? setPrefix(createTitle(text), root) : '',
      ),
    );
    return finish(source, edits);
  }
  const rich = findChild(findChild(title, 'tx'), 'rich');
  const properties = rich ?? findChild(title, 'txPr');
  const paragraph = findChild(properties, 'p');
  const getChildXml = (node: undefined | XmlNode, name: string): string => {
    const child = findChild(node, name);

    return child ? getXml(child) : '';
  };

  edits.push(
    setChild(
      title,
      ['tx', 'layout', 'overlay', 'spPr', 'txPr', 'extLst'],
      'tx',
      setPrefix(
        createTitleText(
          text,
          getChildXml(paragraph, 'pPr'),
          getChildXml(findChild(paragraph, 'r'), 'rPr'),
          getChildXml(properties, 'bodyPr') +
            getChildXml(properties, 'lstStyle') || undefined,
        ),
        root,
      ),
    ),
  );
  return finish(source, edits);
}

/** Axes of the first group, for categories and values or for a scatter chart. */
function convertAxes(
  plotArea: XmlNode,
  group: XmlNode,
  isScatter: boolean,
  isHorizontal: boolean,
): { id: string; xml: string }[] {
  const ids = getAxisIds(group);
  const nodes = plotArea.children.filter(
    (node) =>
      node.name.endsWith('Ax') &&
      node.name !== 'serAx' &&
      ids.includes(getValue(node, 'axId') ?? ''),
  );
  const wasScatter = ['bubbleChart', 'scatterChart'].includes(group.name);
  const isCategoryAxis = (node: XmlNode): boolean =>
    wasScatter
      ? ['b', 't'].includes(getValue(node, 'axPos') ?? '')
      : node.name !== 'valAx';
  const categoryAxis = nodes.find(isCategoryAxis);
  const valueAxis = nodes.find((node) => node !== categoryAxis);

  if (!categoryAxis || !valueAxis) {
    return [];
  }
  return [categoryAxis, valueAxis].map((node) => {
    const isCategory = node === categoryAxis;
    const name = isCategory && !isScatter ? 'catAx' : 'valAx';
    const end = getAxisEnd(name, isScatter);
    const isSameType = isScatter === wasScatter;
    const elementName = isSameType ? node.name : name;
    const position = isCategory === isHorizontal ? 'l' : 'b';
    const wasVertical = ['l', 'r'].includes(getValue(node, 'axPos') ?? 'l');
    const children = node.children
      .filter((child) => isSameType || AXIS_ELEMENTS.includes(child.name))
      .map((child) =>
        child.name === 'axPos' && wasVertical !== (position === 'l')
          ? `<c:axPos val="${position}"/>`
          : getXml(child),
      )
      .join('');

    return {
      id: getValue(node, 'axId') ?? '',
      xml: `<c:${elementName}>${children}${isSameType ? '' : end}</c:${elementName}>`,
    };
  });
}

/** For another kind of chart, which does not draw the same things. */
function convertSeries(
  node: XmlNode,
  kind: ChartKind,
  hasTheme: boolean,
  hasTrendLines: boolean,
  root: XmlNode,
): string {
  const { element } = getKindDetails(kind);
  const index = Number(getValue(node, 'idx') ?? 0);
  const shape = findChild(node, 'spPr');
  const fill =
    findChild(findChild(findChild(node, 'marker'), 'spPr'), 'solidFill') ??
    findChild(shape, 'solidFill') ??
    findChild(findChild(shape, 'ln'), 'solidFill');
  // The one of a new series if it was automatic
  const created = parseXml(
    setPrefix(
      createSeries(
        kind,
        { hasNumericCategories: false, values: '' },
        index,
        hasTheme,
      ),
      root,
    ),
  );
  const looks = fill
    ? setPrefix(createSeriesShape(kind, getXml(fill)), root)
    : created.children
        .filter(({ name }) =>
          ['invertIfNegative', 'marker', 'spPr'].includes(name),
        )
        .map(getXml)
        .join('');
  const get = (name: string): string => {
    const child = findChild(node, name);

    return child ? getLabelsXml(child) : '';
  };
  const getData = (names: string[], newName: string): string => {
    const data = node.children.find(({ name }) => names.includes(name));

    return data
      ? `<c:${newName}>${data.source.slice(data.contentStart, data.contentEnd)}</c:${newName}>`
      : '';
  };
  const [categoryName, valueName] = getDataNames(element);

  return `<c:ser><c:idx val="${index}"/><c:order val="${getValue(node, 'order') ?? index}"/>${get('tx')}${looks}${get('dLbls')}${
    hasTrendLines
      ? node.children
          .filter(({ name }) => name === 'trendline')
          .map(getXml)
          .join('')
      : ''
  }${getData(
    ['cat', 'xVal'],
    categoryName,
  )}${getData(['val', 'yVal'], valueName)}${
    element === 'lineChart' || element === 'scatterChart'
      ? '<c:smooth val="0"/>'
      : ''
  }</c:ser>`;
}

function findPlotArea(root: XmlNode): undefined | XmlNode {
  return findChild(findChild(root, 'chart'), 'plotArea');
}

function findSeries(group: XmlNode): XmlNode[] {
  return group.children.filter(({ name }) => name === 'ser');
}

/** Makes sure that the elements that were added have their namespace. */
function finish(source: string, edits: readonly XmlEdit[]): string {
  const newSource = editXml(source, edits);

  if (newSource === source) {
    return source;
  }
  const root = parseXml(newSource);

  return root.attributes.has('xmlns:a')
    ? newSource
    : editXml(newSource, [updateTag(root, [['xmlns:a', DRAWING_XMLNS]])]);
}

function getAxisIds(group: XmlNode): string[] {
  return group.children
    .filter(({ name }) => name === 'axId')
    .map(({ attributes }) => attributes.get('val') ?? '');
}

/** Without the positions of the labels, as each kind only has some of them. */
function getLabelsXml(node: XmlNode): string {
  const xml = getXml(node);

  return xml.includes('dLblPos')
    ? xml.replaceAll(/<(\w+:)?dLblPos\b[^>]*?(?:\/>|>[^<]*<\/\1dLblPos>)/g, '')
    : xml;
}

/** Of a series that stays in the same kind of group. */
function getSeriesXml(node: XmlNode, hasTrendLines: boolean): string {
  const xml = getLabelsXml(node);

  return hasTrendLines
    ? xml
    : xml.replaceAll(/<(\w+:)?trendline>[^]*?<\/\1trendline>/g, '');
}

function getValue(node: undefined | XmlNode, name: string): string | undefined {
  return findChild(node, name)?.attributes.get('val');
}

/** Only for the cells that are not the same. */
function updateSeries(
  node: XmlNode,
  group: XmlNode,
  { categories, hasNumericCategories, name, values }: SeriesFormulas,
  root: XmlNode,
): XmlEdit[] {
  const [categoryName, valueName] = getDataNames(group.name);

  return (
    [
      ['tx', name, false],
      [categoryName, categories, hasNumericCategories],
      [valueName, values, true],
    ] as const
  ).flatMap(([childName, formula, isNumeric]) => {
    const child = findChild(node, childName);
    const oldFormula = child && findAll(child, 'f').at(0);

    return getText(oldFormula) === (formula ?? '')
      ? []
      : [
          setChild(
            node,
            SERIES_ELEMENTS,
            childName,
            setPrefix(createReference(childName, formula, isNumeric), root),
          ),
        ];
  });
}
