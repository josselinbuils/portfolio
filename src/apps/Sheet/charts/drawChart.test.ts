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
    const rects: { color: string; height: number; y: number }[] = [];
    const texts: string[] = [];
    const context = new Proxy(
      {
        fillRect: (_x: number, y: number, _width: number, height: number) => {
          rects.push({ color: context.fillStyle, height, y });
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

    return { context, rects, texts };
  }

  function draw(kind: ChartKind) {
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
    const source = createChart(
      kind,
      ['B', 'C'].map((column) => ({
        categories: 'Tea!$A$2:$A$4',
        hasNumericCategories: false,
        name: `Tea!$${column}$1`,
        values: `Tea!$${column}$2:$${column}$4`,
      })),
      false,
    );
    const chart = readChart({ source });
    const { context, rects, texts } = createContext();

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
      texts,
    };
  }

  beforeEach(() => {
    vi.resetModules();
  });

  it('draws the calculated values with their axes and their legend', () => {
    const { bars, texts } = draw('Column');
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
    const { bars, texts } = draw('100% stacked column');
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
      expect(draw(kind).texts).toContain(
        kind === 'Doughnut' || kind === 'Pie' ? 'Jan' : 'Green',
      );
    },
  );
});
