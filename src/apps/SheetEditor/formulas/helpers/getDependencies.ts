import { type FunctionDefinition } from '../functions/define';
import { getFunction } from '../functions/getFunction';
import { type Expression, REFERENCE_OPERATORS } from '../parseFormula';
import { type FormulaNode } from './FormulaNode';
import { type TableReference } from './parseTableReference';
import { type SheetValues } from './SheetValues';
import { type Area, FormulaError } from './values';
import { SHEET_ORDER, type WorkbookValues } from './WorkbookValues';

type Dependencies = {
  areas: Area[];
  hasSubtotal: boolean;
  isDynamic: boolean;
  /** Whether a range is where a single value is expected, for the kinds of formulas that make a difference. */
  isSpread: boolean;
  isVolatile: boolean;
  /** In lowercase, of the names, the tables and the sheets. */
  names: Set<string>;
};

/** What a part of a formula is for: a single value, a range, or all the values of an array in any formula. */
type Use = 'array' | 'range' | 'single';

/** Functions whose last range takes the shape of the first one. */
const RESIZED_FUNCTIONS = ['AVERAGEIF', 'SUMIF'];

/** All that a formula may read, apart from the cells that volatile functions find by themselves. */
export function getDependencies(
  tree: Expression,
  { column, row, sheet }: FormulaNode,
  workbook: WorkbookValues,
): Dependencies {
  const dependencies: Dependencies = {
    areas: [],
    hasSubtotal: false,
    isDynamic: false,
    isSpread: false,
    isVolatile: false,
    names: new Set(),
  };
  const { areas, names } = dependencies;
  const visitedNames = new Set<string>();

  function markRange(use: Use) {
    dependencies.isSpread ||= use === 'single';
  }

  function visit(expression: Expression, use: Use) {
    switch (expression.type) {
      case 'call': {
        const { argumentList, name } = expression;
        const definition = getFunction(name);
        dependencies.hasSubtotal ||=
          name === 'SUBTOTAL' || name === 'AGGREGATE';
        dependencies.isDynamic ||= Boolean(definition?.isDynamic);
        dependencies.isVolatile ||= Boolean(definition?.isVolatile);
        const starts = argumentList.map((argument, index) => {
          const start = areas.length;
          visit(argument, getArgumentUse(definition, index, use));

          return start;
        });

        if (
          RESIZED_FUNCTIONS.includes(name) &&
          areas.length === starts[2] + 1
        ) {
          const { bottom, left, right, top } = areas[starts[0]];
          const area = areas[starts[2]];
          areas.push({
            ...area,
            bottom: area.top + bottom - top,
            right: area.left + right - left,
          });
        }
        break;
      }
      case 'name':
        visitName(expression.name, expression.sheetName, use);
        break;
      case 'negation':
      case 'percent':
        visit(expression.operand, use === 'array' ? use : 'single');
        break;
      case 'operations': {
        const start = areas.length;
        const { first, rest } = expression;
        const isReference = REFERENCE_OPERATORS.includes(rest[0].operator);
        const operandUse =
          use === 'array' ? use : isReference ? 'range' : 'single';
        visit(first, operandUse);
        rest.forEach(({ operand }) => visit(operand, operandUse));

        if (isReference) {
          markRange(use);
        }
        // The end of such a range is only known once calculated, but it is most often in the same area
        if (rest[0].operator === ':' && areas.length > start) {
          const sides = areas.slice(start);
          areas.push({
            bottom: Math.max(...sides.map(({ bottom }) => bottom)),
            left: Math.min(...sides.map(({ left }) => left)),
            right: Math.max(...sides.map(({ right }) => right)),
            sheet: sides[0].sheet,
            top: Math.min(...sides.map(({ top }) => top)),
          });
        }
        break;
      }
      case 'range': {
        const { range, sheetName } = expression;

        if (range.top < range.bottom || range.left < range.right) {
          markRange(use);
        }
        if (sheetName !== undefined) {
          const sheetNames = sheetName.toLowerCase().split(':');
          sheetNames.forEach((name) => names.add(name));

          if (sheetNames.length > 1) {
            names.add(SHEET_ORDER);
          }
        }
        getSheets(sheetName).forEach((rangeSheet) =>
          areas.push({ ...range, sheet: rangeSheet }),
        );
        break;
      }
      case 'table':
        if (expression.tableName !== undefined) {
          names.add(expression.tableName.toLowerCase());
        }
        if (!isSingleColumnRow(expression)) {
          markRange(use);
        }
        addArea(() =>
          workbook.getTableArea(expression, sheet, { column, row }),
        );
        break;
    }
  }

  function getSheets(name: string | undefined): readonly SheetValues[] {
    return name === undefined ? [sheet] : workbook.getSheets(name);
  }

  function visitName(name: string, sheetName: string | undefined, use: Use) {
    const key = name.toLowerCase();

    // It may be in its own formula
    if (visitedNames.has(key)) {
      return;
    }
    visitedNames.add(key);
    names.add(key);
    const nameSheet = getSheets(sheetName).at(0);
    const formula = nameSheet && workbook.getName(name, nameSheet);

    if (formula !== undefined) {
      const expression = workbook.parseName(formula, { column, row });

      // The operators of a name always work on all the values
      if (expression) {
        visit(expression, expression.type === 'operations' ? 'array' : use);
      }
    } else if (workbook.getTable(name)) {
      markRange(use);
      addArea(() =>
        workbook.getTableArea({ parts: [], tableName: name }, sheet, {
          column,
          row,
        }),
      );
    }
  }

  /** Nothing to read if the reference is an error. */
  function addArea(getArea: () => Area) {
    try {
      areas.push(getArea());
    } catch (error) {
      if (!(error instanceof FormulaError)) {
        throw error;
      }
    }
  }

  visit(tree, 'single');

  return dependencies;
}

function getArgumentUse(
  definition: FunctionDefinition | undefined,
  index: number,
  use: Use,
): Use {
  if (!definition || use === 'array') {
    return use;
  }
  if (definition.arrayArguments?.includes(index)) {
    return 'array';
  }
  if ('runLazily' in definition) {
    return use;
  }
  return definition.run.takesSingles ? 'single' : 'range';
}

/** Whether a reference to a table is a single cell, such as [@Price]. */
function isSingleColumnRow({ columns, parts }: TableReference): boolean {
  return (
    parts.includes('this row') &&
    columns !== undefined &&
    columns[0] === columns[1]
  );
}
