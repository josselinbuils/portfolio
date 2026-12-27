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
    conditionalFormats: updateItems(sheet.conditionalFormats, (format) => {
      const rule = updateRuleFormulas(format.rule, update);

      return rule === format.rule ? format : { ...format, rule };
    }),
    rows: hasChanged ? rows : sheet.rows,
  };
}

/** Gives the same rule if none of its formulas changes. */
export function updateRuleFormulas(
  rule: ConditionalRule,
  update: (formula: string) => string,
): ConditionalRule {
  const newFormulas = new Set<string>();
  const updateFormula = (formula: string): string => {
    const newFormula = update(formula);

    if (newFormula !== formula) {
      newFormulas.add(newFormula);
    }
    return newFormula;
  };
  const updatePoint = <T extends ScalePoint>(point: T): T =>
    point.formula === undefined
      ? point
      : { ...point, formula: updateFormula(point.formula) };
  const updateRule = (): ConditionalRule => {
    switch (rule.type) {
      case 'colorScale':
        return { ...rule, points: rule.points.map(updatePoint) };
      case 'comparison':
        return { ...rule, formulas: rule.formulas.map(updateFormula) };
      case 'formula':
        return { ...rule, formula: updateFormula(rule.formula) };
      case 'iconSet':
        return { ...rule, points: rule.points.map(updatePoint) };
      default:
        return rule;
    }
  };
  const newRule = updateRule();

  return newFormulas.size > 0 ? newRule : rule;
}

/** Gives the same list if none of its items changes. */
function updateItems<T>(
  items: readonly T[],
  update: (item: T) => T,
): readonly T[] {
  const newItems = items.map(update);

  return newItems.every((item, index) => item === items[index])
    ? items
    : newItems;
}
