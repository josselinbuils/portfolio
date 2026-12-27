import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type CellValue } from '../../../types/Workbook';
import { RecalculationEffect } from './RecalculationEffect';
import { createView, type GridView } from './view';

const values = vi.hoisted(() => new Map<number, CellValue>());

vi.mock('../../../store/calculator', () => ({
  getValue: (_: string, { row }: { row: number }) => values.get(row),
}));

describe('RecalculationEffect', () => {
  let now = 0;

  beforeEach(() => {
    now = 1000;
    values.clear();
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });

  function getView(formulas: string[], sheetId = 'budget'): GridView {
    const sheet = {
      columns: new Map(),
      defaultColumnWidth: 100,
      defaultRowHeight: 20,
      frozen: { columns: 0, rows: 0 },
      id: sheetId,
      rows: new Map(
        formulas.map((formula, row) => [
          row,
          { cells: new Map([[0, { formula, styleIndex: 0 }]]) },
        ]),
      ),
    } as unknown as GridView['sheet'];

    return createView(
      { styles: [{ format: 'General' }] } as unknown as GridView['workbook'],
      sheet,
      { height: 300, scrollLeft: 0, scrollTop: 0, width: 400 },
    );
  }

  it('lights up the formulas that give something else, one after the other', () => {
    const effect = new RecalculationEffect();

    values.set(0, 1).set(1, 2).set(2, 3);
    expect(effect.follow(getView(['A9', 'B9', 'C9']))).toBe(false);

    values.set(0, 10).set(2, 30);
    expect(effect.follow(getView(['A9', 'B9', 'C9']))).toBe(true);
    expect(effect.getMotion({ column: 0, row: 0 })).toEqual({
      light: 1,
      shift: 1,
    });
    expect(effect.getMotion({ column: 0, row: 1 })).toBeUndefined();
    expect(effect.getMotion({ column: 0, row: 2 })?.light).toBe(0);
  });

  it('ends', () => {
    const effect = new RecalculationEffect();
    const nextView = getView(['A9']);

    values.set(0, 1);
    effect.follow(getView(['A9']));
    values.set(0, 2);
    effect.follow(nextView);

    now += 500;
    expect(effect.follow(nextView)).toBe(true);
    expect(effect.getMotion({ column: 0, row: 0 })?.shift).toBe(0);
    now += 1000;
    expect(effect.follow(nextView)).toBe(false);
    expect(effect.getMotion({ column: 0, row: 0 })).toBeUndefined();
  });

  it('leaves the formulas that were typed and the other sheets alone', () => {
    const effect = new RecalculationEffect();

    values.set(0, 1);
    effect.follow(getView(['A9']));
    values.set(0, 2);
    expect(effect.follow(getView(['B9']))).toBe(false);
    values.set(0, 3);
    expect(effect.follow(getView(['B9'], 'expenses'))).toBe(false);
  });
});
