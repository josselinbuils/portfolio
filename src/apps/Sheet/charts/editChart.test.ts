import { describe, expect, it } from 'vitest';

import { parseXml } from '../file/helpers/xml';
import {
  getKind,
  getOtherKind,
  setKind,
  setLegend,
  setSeries,
  setTitle,
} from './editChart';
import {
  CHART_KINDS,
  type ChartKind,
  createChart,
  type SeriesFormulas,
} from './helpers/chartXml';
import { readChart } from './readChart';

describe('editChart', () => {
  const KINDS = Object.keys(CHART_KINDS) as ChartKind[];
  /** As some libraries write it, without any prefix. */
  const FILE_CHART =
    '<chartSpace xmlns="http://schemas.openxmlformats.org/drawingml/2006/chart"><chart><plotArea><barChart><barDir val="col"/><grouping val="clustered"/><ser><idx val="0"/><order val="0"/><spPr><a:solidFill xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:srgbClr val="123456"/></a:solidFill></spPr><dLbls><dLblPos val="outEnd"/><showVal val="1"/></dLbls><val><numRef><f>Tea!$B$1:$B$3</f><numCache><ptCount val="1"/><pt idx="0"><v>5</v></pt></numCache></numRef></val></ser><gapWidth val="80"/><axId val="1"/><axId val="2"/></barChart><catAx><axId val="1"/><scaling/><axPos val="b"/><title><overlay val="0"/></title><crossAx val="2"/></catAx><valAx><axId val="2"/><scaling><max val="9"/></scaling><axPos val="l"/><crossAx val="1"/></valAx></plotArea></chart></chartSpace>';

  function createFormulas(count: number): SeriesFormulas[] {
    return Array.from({ length: count }, (_, index) => ({
      categories: 'Tea!$A$2:$A$4',
      hasNumericCategories: false,
      name: `Tea!$${'BCD'[index]}$1`,
      values: `Tea!$${'BCD'[index]}$2:$${'BCD'[index]}$4`,
    }));
  }

  function read(source: string) {
    expect(() => parseXml(source)).not.toThrow();
    const chart = readChart({ source });

    if (!chart) {
      throw new Error('The chart is not drawn.');
    }
    return chart;
  }

  it.each(KINDS)('goes from and to any kind: %s', (kind) => {
    const source = createChart(kind, createFormulas(2), true);

    expect(getKind(source)).toBe(kind);

    for (const newKind of KINDS) {
      const newSource = setKind(source, newKind, true);
      const [{ axisIds, series }] = read(newSource).groups;

      expect(getKind(newSource)).toBe(newKind);
      expect(series.map(({ values }) => values?.formula)).toEqual([
        'Tea!$B$2:$B$4',
        'Tea!$C$2:$C$4',
      ]);
      expect(series[0].categories?.formula).toBe('Tea!$A$2:$A$4');
      expect(axisIds.every((id) => read(newSource).axes.has(id))).toBe(true);
    }
    expect(setKind(source, kind, true)).toBe(source);
  });

  it('keeps the axes and the colors of a file', () => {
    const { axes, groups } = read(setKind(FILE_CHART, 'Line', false));

    expect(axes.get('1')?.title).toBeDefined();
    expect(axes.get('2')?.max).toBe(9);
    expect(groups[0].series[0]).toMatchObject({
      labels: { position: undefined, shown: ['value'] },
      stroke: { color: '#123456' },
    });
    expect(setKind(FILE_CHART, 'Stacked bar', false)).toContain(
      '<gapWidth val="80"/><overlap val="100"/>',
    );
  });

  it('only changes the cells that are not the same', () => {
    const [first] = createFormulas(1);
    const same = { hasNumericCategories: false, values: 'Tea!$B$1:$B$3' };

    expect(setSeries(FILE_CHART, [same], false)).toBe(FILE_CHART);

    const source = setSeries(FILE_CHART, [same, first], false);
    const [{ series }] = read(source).groups;

    expect(source).toContain('<v>5</v>');
    expect(series.map(({ index }) => index)).toEqual([0, 1]);
    expect(setSeries(source, [first], false)).not.toContain('<v>5</v>');
    expect(read(setSeries(source, [first], false)).groups[0].series).toEqual([
      expect.objectContaining({ fill: '#123456', index: 0 }),
    ]);
  });

  it('removes the axes of the series that go away', () => {
    const [group] = /<barChart>.*<\/barChart>/.exec(FILE_CHART) ?? [''];
    const line = group
      .replaceAll('barChart', 'lineChart')
      .replace('<barDir val="col"/>', '')
      .replace(
        '<axId val="1"/><axId val="2"/>',
        '<axId val="3"/><axId val="4"/>',
      );
    const source = FILE_CHART.replace(
      '</barChart>',
      `</barChart>${line}`,
    ).replace(
      '</plotArea>',
      '<catAx><axId val="3"/></catAx><valAx><axId val="4"/></valAx></plotArea>',
    );
    const { axes, groups } = read(setSeries(source, createFormulas(1), false));

    expect(getKind(source)).toBeUndefined();
    expect(groups).toHaveLength(1);
    expect([...axes.keys()]).toEqual(['1', '2']);
  });

  it('adds, changes and removes the title and the legend', () => {
    const source = setTitle(setLegend(FILE_CHART, 'Right'), 'Tea & <co>');
    const changed = setTitle(setLegend(source, 'Top'), 'Two\nlines');
    const removed = setTitle(setLegend(changed, 'None'), '');

    expect(read(source)).toMatchObject({
      legend: { position: 'right' },
      title: { text: { cache: ['Tea & <co>'] } },
    });
    expect(read(changed)).toMatchObject({
      legend: { position: 'top' },
      title: { font: { fontSize: 14 }, text: { cache: ['Two\nlines'] } },
    });
    expect(read(removed)).toMatchObject({
      legend: undefined,
      title: undefined,
    });
  });

  it('changes the kinds that cannot be chosen, but not their cells', () => {
    const source = createChart('Scatter', createFormulas(2), true)
      .replaceAll('scatterChart', 'bubbleChart')
      .replaceAll('</c:yVal>', '</c:yVal><c:bubbleSize/>');

    expect(getKind(source)).toBeUndefined();
    expect(getOtherKind(source)).toBe('Bubble');
    expect(setSeries(source, createFormulas(3), true)).toBe(source);

    const newSource = setKind(source, 'Column', true);

    expect(getKind(newSource)).toBe('Column');
    expect(getOtherKind(newSource)).toBeUndefined();
    expect(newSource).not.toContain('bubble');
    expect(read(newSource).groups[0].series[0].values?.formula).toBe(
      'Tea!$B$2:$B$4',
    );
  });

  it('keeps the trend lines where they are allowed', () => {
    const source = createChart('Column', createFormulas(1), true).replace(
      '<c:cat>',
      '<c:trendline><c:trendlineType val="log"/></c:trendline><c:cat>',
    );
    const getTrends = (kind: ChartKind) =>
      setKind(source, kind, true).match(/<c:trendline>/g)?.length ?? 0;

    expect(getTrends('Line')).toBe(1);
    expect(getTrends('Bar')).toBe(1);
    expect(getTrends('Stacked column')).toBe(0);
    expect(getTrends('Stacked area')).toBe(0);
    expect(getTrends('Pie')).toBe(0);
  });
});
