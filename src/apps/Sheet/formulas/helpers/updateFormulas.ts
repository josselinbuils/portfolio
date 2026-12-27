import { replaceFormulas } from '../../file/helpers/updateReferences';
import {
  type ConditionalRule,
  type ScalePoint,
} from '../../types/ConditionalFormat';
import { type RangeRule, type RuleUpdater } from '../../types/RangeRule';
import { type ValidationRule } from '../../types/Validation';
import {
  type Cell,
  type Position,
  type Sheet,
  type SheetObject,
} from '../../types/Workbook';

/** Changes the formulas of a sheet, where the cells that stay the same are kept. */
export function updateFormulas(
  sheet: Sheet,
  /** The position is only given for a cell, not for a rule or a chart. */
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
    conditionalFormats: updateRules(
      sheet.conditionalFormats,
      updateRuleFormulas,
      update,
    ),
    objects: updateCharts(sheet.objects, update),
    rows: hasChanged ? rows : sheet.rows,
    validations: updateRules(
      sheet.validations,
      updateValidationFormulas,
      update,
    ),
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

/** Gives the same rule if none of its formulas changes. */
export function updateValidationFormulas(
  rule: ValidationRule,
  update: (formula: string) => string,
): ValidationRule {
  const formulas = rule.formulas.map(update);

  return formulas.every((formula, index) => formula === rule.formulas[index])
    ? rule
    : { ...rule, formulas };
}

/** The same objects if no chart changes. */
function updateCharts(
  objects: Sheet['objects'],
  update: (formula: string) => string,
): Sheet['objects'] {
  const newObjects = objects.map((object): SheetObject => {
    const source = object.chart && replaceFormulas(object.chart.source, update);

    return source === object.chart?.source || source === undefined
      ? object
      : { ...object, chart: { source } };
  });

  return newObjects.some((object, index) => object !== objects[index])
    ? newObjects
    : objects;
}

/** Gives the same list if none of its rules changes. */
function updateRules<R, T extends RangeRule<R>>(
  items: readonly T[],
  updateRule: RuleUpdater<R>,
  update: (formula: string) => string,
): readonly T[] {
  const newItems = items.map((item) => {
    const rule = updateRule(item.rule, update);

    return rule === item.rule ? item : { ...item, rule };
  });

  return newItems.every((item, index) => item === items[index])
    ? items
    : newItems;
}
