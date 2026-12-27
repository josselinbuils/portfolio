import { getDisplay } from '../../../store/getDisplay';
import { getCell } from '../../../store/utils/cells';
import {
  type CellValue,
  type Position,
  type Workbook,
} from '../../../types/Workbook';
import { getCellKey, getPanes, type GridView } from './view';

/** What is left of the effect on a cell, all the values from 0 to 1. */
export type Motion = {
  light: number;
  /** How far the text is from its place. */
  shift: number;
};

type ShownFormulas = {
  formulas: ReadonlyMap<number, { formula: string; value?: CellValue }>;
  sheetId: string;
  workbook: Workbook;
};

const LIGHT_MS = 1400;
/** Part of the time before the light starts to fade. */
const LIGHT_STEADY = 0.55;
const SLIDE_MS = 350;
const STEP_MS = 30;
/** Between the first cell and the last one. */
const WAVE_MS_MAX = 600;

/** Lights up the formulas that give something else after a change, one after the other. */
export class RecalculationEffect {
  private delays: ReadonlyMap<number, number> = new Map();
  private end = 0;
  private now = 0;
  private shown?: ShownFormulas;
  private start = 0;

  /** To call before each drawing, returns whether another one has to follow. */
  follow(view: GridView): boolean {
    const { shown } = this;
    const { sheet, workbook } = view;
    const formulas = getShownFormulas(view);

    this.now = performance.now();

    if (shown?.sheetId !== sheet.id) {
      this.end = 0;
    } else if (shown.workbook !== workbook) {
      const keys = [...formulas]
        .filter(([key, { formula, value }]) => {
          const last = shown.formulas.get(key);

          return last?.formula === formula && last.value !== value;
        })
        .map(([key]) => key);

      if (
        keys.length > 0 &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        const step = Math.min(STEP_MS, WAVE_MS_MAX / keys.length);

        this.delays = new Map(keys.map((key, index) => [key, index * step]));
        this.end = this.now + keys.length * step + LIGHT_MS;
        this.start = this.now;
      }
    }
    this.shown = { formulas, sheetId: sheet.id, workbook };

    return this.now < this.end;
  }

  getMotion(position: Position): Motion | undefined {
    const delay =
      this.now < this.end ? this.delays.get(getCellKey(position)) : undefined;

    if (delay === undefined) {
      return undefined;
    }
    const time = this.now - this.start - delay;
    const fading = (time / LIGHT_MS - LIGHT_STEADY) / (1 - LIGHT_STEADY);

    return {
      light: time < 0 ? 0 : 1 - Math.min(Math.max(fading, 0), 1),
      shift: (1 - Math.min(Math.max(time / SLIDE_MS, 0), 1)) ** 2,
    };
  }
}

function getShownFormulas(view: GridView): ShownFormulas['formulas'] {
  const { sheet, workbook } = view;
  const formulas = new Map<number, { formula: string; value?: CellValue }>();

  for (const { range } of getPanes(view)) {
    for (let row = range.top; row <= range.bottom; row++) {
      for (let column = range.left; column <= range.right; column++) {
        const position = { column, row };
        const formula = getCell(sheet, position)?.formula;

        if (formula !== undefined) {
          const { value } = getDisplay(workbook, sheet, position);

          formulas.set(getCellKey(position), { formula, value });
        }
      }
    }
  }
  return formulas;
}
