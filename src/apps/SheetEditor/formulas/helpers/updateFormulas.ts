import {
  type ConditionalRule,
  type ScalePoint,
} from '../../types/ConditionalFormat';
import { type Cell, type Position, type Sheet } from '../../types/Workbook';

/** Changes the formulas of a sheet, where the cells that stay the same are kept. */
export function updateFormulas(
  sheet: Sheet,
  /** The position is only given for a cell, not for a conditional format. */
  update: (formula: string, position?: Position) => string,
): Sheet {
  const rows = new Map(sheet.rows);
  let hasChanged = false;

  for (const [row, content] of sheet.rows) {
    let cells: Map<number, Cell> | undefined;

    for (const [column, cell] of content.cells) {
      const formula =
        cell.formula === undefined
          ? undefined
          : update(cell.formula, { column, row });

      if (formula !== cell.formula) {
        cells ??= new Map(content.cells);
        cells.set(column, { ...cell, formula });
      }
    }
    if (cells) {
      hasChanged = true;
      rows.set(row, { ...content, cells });
    }
  }
  return {
    ...sheet,
    conditionalFormats: sheet.conditionalFormats.map((format) => ({
      ...format,
      rule: updateRuleFormulas(format.rule, update),
    })),
    rows: hasChanged ? rows : sheet.rows,
  };
}

export function updateRuleFormulas(
  rule: ConditionalRule,
  update: (formula: string) => string,
): ConditionalRule {
  const updatePoint = <T extends ScalePoint>(point: T): T =>
    point.formula === undefined
      ? point
      : { ...point, formula: update(point.formula) };

  switch (rule.type) {
    case 'colorScale':
      return { ...rule, points: rule.points.map(updatePoint) };
    case 'dataBar':
      return rule;
    case 'formula':
      return { ...rule, formula: update(rule.formula) };
    case 'iconSet':
      return { ...rule, points: rule.points.map(updatePoint) };
  }
}
