import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestWorkbook } from '../formulas/helpers/createTestWorkbook';
import { calculate } from '../store/calculator';
import { type CellStyle } from '../types/CellStyle';
import { type OpenedFile } from '../types/OpenedFile';
import { drawChart } from './drawChart';
import { type ChartKind, createChart } from './helpers/chartXml';
import { readChart } from './readChart';

describe('drawChart', () => {
  const RECT = { height: 300, width: 500, x: 0, y: 0 };

  /** Notes what is drawn, with letters of 6 pixels. */
  function createContext() {
    const circles: number[] = [];
    const rects: {
      color: string;
      height: number;
      width: number;
      y: number;
    }[] = [];
    const texts: string[] = [];
    const context = new Proxy(
      {
        arc: (_x: number, _y: number, radius: number) => {
          circles.push(radius);
        },
        fillRect: (_x: number, y: number, width: number, height: number) => {
          rects.push({ color: context.fillStyle, height, width, y });
        },
        fillStyle: '',
        fillText: (text: string) => texts.push(text),
        measureText: (text: string) => ({ width: text.length * 6 }),
      },
      {
        get: (target, key) =>
          key in target ? target[key as keyof typeof target] : () => undefined,
      },
    );

    return { circles, context, rects, texts };
  }

  function createSource(kind: ChartKind): string {
    return createChart(
      kind,
      ['B', 'C'].map((column) => ({
        categories: 'Tea!$A$2:$A$4',
        hasNumericCategories: false,
        name: `Tea!$${column}$1`,
        values: `Tea!$${column}$2:$${column}$4`,
      })),
      false,
    );
  }

  function draw(source: string) {
    const workbook = createTestWorkbook(
      {
        Tea: {
          A2: 'Jan',
          A3: 'Feb',
          A4: 'Mar',
          B1: 'Green',
          B2: 10,
          B3: '=B2*2',
          C1: 'Black',
          C2: 30,
          C3: 20,
          C4: 40,
        },
      },
      { styles: [{ format: 'General' } as CellStyle] },
    );
    const chart = readChart({ source });
    const { circles, context, rects, texts } = createContext();

    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => context }),
    });
    calculate({ file: {} as OpenedFile, workbook });

    if (chart) {
      drawChart(
        context as unknown as CanvasRenderingContext2D,
        chart,
        workbook,
        RECT,
      );
    }
    return {
      bars: (color: string) =>
        rects.filter((rect) => rect.color === color && rect.height !== 8),
      circles,
      texts,
    };
  }

  beforeEach(() => {
    vi.resetModules();
  });

  it('draws the calculated values with their axes and their legend', () => {
    const { bars, texts } = draw(createSource('Column'));
    const [first, second, ...others] = bars('#4472c4');

    expect(second.height / first.height).toBeCloseTo(2);
    expect(second.y + second.height).toBeCloseTo(first.y + first.height);
    // The empty cell has no bar
    expect(others).toEqual([]);
    expect(texts).toEqual(
      expect.arrayContaining(['Green', 'Black', 'Jan', 'Mar', '0', '40']),
    );
  });

  it('stacks the series', () => {
    const { bars, texts } = draw(createSource('100% stacked column'));
    const [green] = bars('#4472c4');
    const [black, , last] = bars('#ed7d31');

    expect(black.y + black.height).toBeCloseTo(green.y);
    expect(black.height / green.height).toBeCloseTo(3);
    expect(last.height).toBeCloseTo(black.height + green.height);
    expect(texts).toContain('100%');
  });

  it.each(['Area', 'Bar', 'Doughnut', 'Line', 'Pie', 'Scatter'] as const)(
    'draws the other kinds: %s',
    (kind) => {
      expect(draw(createSource(kind)).texts).toContain(
        kind === 'Doughnut' || kind === 'Pie' ? 'Jan' : 'Green',
      );
    },
  );

  it.each([
    ['area3DChart', 'areaChart', 'Area'],
    ['bar3DChart', 'barChart', 'Column'],
    ['line3DChart', 'lineChart', 'Line'],
    ['radarChart', 'lineChart', 'Line'],
    ['stockChart', 'lineChart', 'Line'],
  ] as const)(
    'draws the kinds that come from a file: %s',
    (name, old, kind) => {
      const { texts } = draw(createSource(kind).replaceAll(old, name));

      expect(texts).toEqual(expect.arrayContaining(['Green', 'Black', 'Jan']));
      expect(texts).toContain('40');
    },
  );

  it('draws the bands of a surface', () => {
    const { texts } = draw(
      createSource('Area').replaceAll('areaChart', 'surfaceChart'),
    );

    expect(texts).toEqual(expect.arrayContaining(['0-5', '35-40', 'Jan']));
  });

  it('gives the bubbles an area that follows their size', () => {
    const { circles } = draw(
      createSource('Scatter')
        .replaceAll('scatterChart', 'bubbleChart')
        .replaceAll(
          '</c:yVal>',
          '</c:yVal><c:bubbleSize><c:numRef><c:f>Tea!$C$2:$C$4</c:f></c:numRef></c:bubbleSize>',
        ),
    );
    const [jan, feb] = circles;

    // The last one of the first series has no value
    expect(circles).toHaveLength(5);
    expect((jan / feb) ** 2).toBeCloseTo(30 / 20);
  });

  it('draws the trend of a series, with its equation and its name', () => {
    const { texts } = draw(
      createSource('Line').replace(
        '<c:cat>',
        '<c:trendline><c:trendlineType val="linear"/><c:dispRSqr val="1"/><c:dispEq val="1"/></c:trendline><c:cat>',
      ),
    );

    expect(texts).toEqual(
      expect.arrayContaining(['Linear (Green)', 'y = 10x', ' = 1']),
    );
  });

  it('draws the tiles of a treemap from its cells', () => {
    const source =
      '<cx:chartSpace xmlns:cx="cx"><cx:chartData><cx:data id="0"><cx:strDim type="cat"><cx:f>Tea!$A$2:$A$4</cx:f></cx:strDim><cx:numDim type="size"><cx:f>Tea!$C$2:$C$4</cx:f></cx:numDim></cx:data></cx:chartData><cx:chart><cx:title/><cx:plotArea><cx:plotAreaRegion><cx:series layoutId="treemap"><cx:dataLabels><cx:visibility categoryName="1" value="1"/></cx:dataLabels><cx:dataId val="0"/></cx:series></cx:plotAreaRegion></cx:plotArea></cx:chart></cx:chartSpace>';
    const { bars, texts } = draw(source);
    const [jan, mar] = ['#4472c4', '#a5a5a5'].map((color) => {
      const [{ height, width }] = bars(color);

      return height * width;
    });

    expect(mar / jan).toBeCloseTo(40 / 30);
    expect(texts).toEqual(
      expect.arrayContaining(['Jan, 30', 'Feb, 20', 'Mar, 40']),
    );
    expect(readChart({ source: source.replace('treemap', 'funnel') })).toBe(
      undefined,
    );
  });
});
