import {
  createRange,
  isInRange,
  isSameRange,
  isSingleCell,
  joinRanges,
} from '../store/utils/ranges';
import {
  type Cell,
  type CellValue,
  type GetValue,
  type Position,
  type Range,
  type Workbook,
} from '../types/Workbook';
import { COLUMNS_MAX, ROWS_MAX } from './addresses';
import { resetBudget, runWithBudget } from './helpers/budget';
import { Evaluator } from './helpers/Evaluator';
import { findCellChanges } from './helpers/findCellChanges';
import { FormulaNode, type RangeNode } from './helpers/FormulaNode';
import { getDependencies } from './helpers/getDependencies';
import { parseSafely } from './helpers/parseSafely';
import { PendingError } from './helpers/PendingError';
import { type SheetValues } from './helpers/SheetValues';
import { UnsupportedError } from './helpers/UnsupportedError';
import {
  FormulaError,
  isError,
  isMatrix,
  type Matrix,
  type Scalar,
} from './helpers/values';
import { WorkbookValues } from './helpers/WorkbookValues';

export type Calculator = {
  /** Value of a formula as if it were in a cell, where its ranges give all their values. */
  evaluate: (
    formula: string,
    sheetId: string,
    position: Position,
  ) => CellValue | undefined;
  /** Cells that a formula refers to, nothing if it cannot be calculated. */
  getAreas: (
    formula: string,
    sheetId: string,
    position: Position,
  ) => { range: Range; sheetId: string }[] | undefined;
  /** Cells filled by the formula of a cell, unless it is an ordinary one. */
  getFilledRange: (sheetId: string, position: Position) => Range | undefined;
  getValue: GetValue;
  /** Whether an ordinary formula takes the value of its own row or column in a range. */
  hasIntersection: (sheetId: string, position: Position) => boolean;
  /** Whether a function is not supported, so that a value of the file is kept although what it depends on changed. */
  isOutdated: (sheetId: string, position: Position) => boolean;
  /** Calculates again what depends on the differences with the previous workbook. */
  update: (workbook: Workbook) => void;
};

type ChangedCell = { column: number; row: number; sheet: SheetValues };

type Node = FormulaNode | RangeNode;

const CURRENT_TIME = /\b(?:NOW|TODAY)\s*\(/i;
/** A formula that fills more cells may be read by another one that does the same, and so on. */
const PASSES_MAX = 100;
const OLD_NODES_MAX = 1000;

/** The values of the file are used until something that they depend on changes, unless it says that they are old. */
export function createCalculator(initialWorkbook: Workbook): Calculator {
  /** Formulas that cannot fill their cells because of what is there. */
  const blockedNodes = new Set<FormulaNode>();
  const values = new WorkbookValues();
  const evaluator = new Evaluator(values);
  /** Formulas that make no sense for the app, which may depend on anything. */
  const unreadNodes = new Set<FormulaNode>();
  const volatileNodes = new Set<FormulaNode>();
  let changedCells: ChangedCell[] = [];
  let changedNodes: FormulaNode[] = [];
  let isLinked = false;
  let nodeCount = 0;
  let oldNodeCount = 0;
  let workbook = initialWorkbook;

  function addNode(
    cell: Cell,
    sheet: SheetValues,
    row: number,
    column: number,
  ): FormulaNode {
    const node = new FormulaNode(cell, sheet, row, column);
    sheet.nodes.set(row, column, node);
    nodeCount++;

    const tree = parseSafely(cell.formula ?? '');

    if (tree) {
      const { areas, hasSubtotal, isDynamic, isSpread, isVolatile, names } =
        getDependencies(tree, node, values);
      node.isDynamic =
        cell.isDynamic === true ||
        isDynamic ||
        (!cell.arrayRange && tree.type === 'call' && tree.name === 'XLOOKUP');
      node.isSpread = isSpread;
      node.isSubtotal = hasSubtotal;
      node.isVolatile = isVolatile;
      node.names = [...names];
      node.tree = tree;

      for (const { sheet: areaSheet, ...range } of areas) {
        areaSheet.listen(node, range);
      }
    } else {
      unreadNodes.add(node);
    }
    if (node.isVolatile) {
      volatileNodes.add(node);
    }
    fillCells(node, node.range);

    return node;
  }

  function removeNode(node: FormulaNode) {
    node.isRemoved = true;
    node.sheet.nodes.delete(node.row, node.column);
    fillCells(node, undefined);
    blockedNodes.delete(node);
    unreadNodes.delete(node);
    volatileNodes.delete(node);
    nodeCount--;
    oldNodeCount++;
  }

  /** Reads all the formulas, which is only done once something has to be calculated. */
  function link() {
    for (const sheet of values.sheets.values()) {
      for (const [row, { cells }] of sheet.sheet.rows) {
        for (const [column, cell] of cells) {
          if (cell.formula !== undefined) {
            addNode(cell, sheet, row, column);
          }
        }
      }
    }
    isLinked = true;
  }

  function changeCell(
    cell: Cell | undefined,
    sheet: SheetValues,
    row: number,
    column: number,
  ) {
    const filler = sheet.fillers.get(row, column);
    let node = sheet.nodes.get(row, column);
    changedCells.push({ column, row, sheet });

    if (filler?.isDynamic) {
      changedNodes.push(filler);
    }
    // It is already the new one if it was just linked
    if (node && node.cell !== cell) {
      removeNode(node);
      addChangedCells(node, node.range);
      node = undefined;
    }
    if (cell?.formula !== undefined) {
      changedNodes.push(node ?? addNode(cell, sheet, row, column));
    }
  }

  /** Finds again what the formulas read when a name, a table or a sheet is not the same. */
  function changeNames(names: ReadonlySet<string>) {
    const nodes = getNodes().filter((node) =>
      node.names.some((name) => names.has(name)),
    );

    for (const node of nodes) {
      const { cell, column, row, sheet, value } = node;
      removeNode(node);
      addChangedCells(node, node.range);
      const newNode = addNode(cell, sheet, row, column);
      newNode.value = value;
      changedNodes.push(newNode);
    }
  }

  function addChangedCells({ column, row, sheet }: FormulaNode, range: Range) {
    for (let y = range.top; y <= range.bottom; y++) {
      for (let x = range.left; x <= range.right; x++) {
        if (x !== column || y !== row) {
          changedCells.push({ column: x, row: y, sheet });
        }
      }
    }
  }

  function getNodes(sheets = [...values.sheets.values()]): FormulaNode[] {
    return sheets.flatMap(({ nodes }) =>
      [...nodes.columns.values()].flatMap((rows) => [...rows.values()]),
    );
  }

  function calculate() {
    resetBudget();

    for (
      let pass = 0;
      pass < PASSES_MAX && (changedCells.length > 0 || changedNodes.length > 0);
      pass++
    ) {
      // They may read or fill any cell
      changedNodes = [...changedNodes, ...blockedNodes, ...volatileNodes];
      const nodes = markPendingNodes();
      changedCells = [];
      changedNodes = [];
      values.clearCaches();
      calculateNodes(nodes);
    }
    changedCells = [];
    resetBudget();
  }

  /** Everything that depends on the changes, with the number of ones that each has to wait for. */
  function markPendingNodes(): Node[] {
    const nodes: Node[] = [];

    function mark(node: Node, hasNewInput: boolean) {
      if (!node.isPending) {
        node.isPending = true;
        node.waitingCount = 0;
        nodes.push(node);
      }
      node.hasNewInput ||= hasNewInput;
    }

    for (const node of changedNodes) {
      if (!node.isRemoved) {
        mark(node, true);
      }
    }
    for (const { column, row, sheet } of changedCells) {
      sheet.forEachListener(row, column, (listener) => mark(listener, true));
    }
    for (const node of nodes) {
      if (node instanceof FormulaNode) {
        node.waitedRange = node.range;
      }
      forEachListener(node, (listener) => {
        mark(listener, false);
        listener.waitingCount++;
      });
    }
    return nodes;
  }

  function calculateNodes(nodes: readonly Node[]) {
    const readyNodes = nodes.filter(({ waitingCount }) => waitingCount === 0);

    for (const node of readyNodes) {
      let hasChanged = node.hasNewInput;

      if (node instanceof FormulaNode) {
        // It may already be calculated, for a formula that finds its cells by itself
        if (node.isPending && node.hasNewInput) {
          calculateNode(node);
        }
        ({ hasChanged } = node);
        node.hasChanged = false;
      }
      node.hasNewInput = false;
      node.isPending = false;
      forEachListener(node, (listener) => {
        listener.hasNewInput ||= hasChanged;

        if (--listener.waitingCount === 0) {
          readyNodes.push(listener);
        }
      });
    }
    // The other ones wait for each other, unless they do not really read all that they mention
    for (const node of nodes) {
      if (node instanceof FormulaNode && node.isPending) {
        calculateNode(node);
        node.hasChanged = false;
      }
      node.hasNewInput = false;
      node.isPending = false;
    }
  }

  /** Calculates a formula, after the other ones that it turns out to need. */
  function calculateNode(firstNode: FormulaNode) {
    const stack = [firstNode];

    while (stack.length > 0) {
      const node = stack[stack.length - 1];

      if (!node.isPending) {
        stack.pop();
        continue;
      }
      try {
        setResult(node, runNode(node));
      } catch (error) {
        if (!(error instanceof PendingError)) {
          throw error;
        }
        node.isEvaluating = true;
        const nextNodes = error.nodes.filter(
          ({ isEvaluating }) => !isEvaluating,
        );

        if (nextNodes.length > 0) {
          nextNodes.forEach((item) => stack.push(item));
        } else {
          // Each formula waits for the next one, and the last one for the first one
          const start = Math.min(
            ...error.nodes.map((item) => stack.lastIndexOf(item)),
          );
          values.tracker.hasReadOutdated = false;
          stack
            .slice(start)
            .filter(({ isEvaluating }) => isEvaluating)
            .forEach((item) =>
              setResult(
                item,
                workbook.isIterative && item.value !== undefined
                  ? undefined
                  : { error: '#REF!' },
              ),
            );
        }
      }
    }
  }

  /**
   * Undefined if the value has to be kept because a function is not supported.
   * @throws a PendingError.
   */
  function runNode(node: FormulaNode): Matrix | Scalar {
    const { tracker } = values;
    const { tree } = node;
    tracker.hasReadOutdated = false;

    try {
      if (!tree) {
        throw UnsupportedError.instance;
      }
      const result = runWithBudget(() => evaluator.calculate(node, tree));
      node.isSpread ||= evaluator.hasSpread;

      return result;
    } catch (error) {
      if (error instanceof FormulaError) {
        return error.value;
      }
      if (!(error instanceof RangeError || error instanceof UnsupportedError)) {
        throw error;
      }
      return node.cell.value === undefined ? { error: '#NAME?' } : undefined;
    }
  }

  function setResult(node: FormulaNode, result: Matrix | Scalar) {
    const { isOutdated, value } = node;
    node.isEvaluating = false;
    node.isPending = false;

    if (result === undefined) {
      node.hasChanged = !isOutdated;
      node.isOutdated = true;
      return;
    }
    const { hasReadOutdated } = values.tracker;
    let isBlocked = false;

    if (node.isDynamic) {
      const range = getResultRange(node, result);
      isBlocked = !range || hasObstacle(node, range);
      updateRange(node, isBlocked ? undefined : range);
    }
    if (isBlocked) {
      blockedNodes.add(node);
    } else {
      blockedNodes.delete(node);
    }
    node.isOutdated = hasReadOutdated;
    node.setResult(isBlocked ? { error: '#SPILL!' } : result);
    node.hasChanged =
      isMatrix(result) ||
      hasReadOutdated !== isOutdated ||
      !isSame(node.value, value);
  }

  /** The formulas that read the cells that are no longer filled, or that now are, have to be calculated after. */
  function updateRange(node: FormulaNode, resultRange: Range | undefined) {
    const { cell, column, range, row, sheet } = node;
    const ownRange = cell.arrayRange ?? createRange({ column, row });
    const nextRange = joinRanges(ownRange, resultRange ?? ownRange);

    if (!isSameRange(range, nextRange)) {
      fillCells(node, nextRange);
      sheet.clearCaches();
      addChangedCells(node, joinRanges(range, nextRange));
    }
  }

  /** The formula as if it were in a cell, outside of the sheet. */
  function createLooseNode(
    formula: string,
    sheetId: string,
    position: Position,
  ): FormulaNode | undefined {
    const sheet = values.sheets.get(sheetId);

    if (!sheet) {
      return undefined;
    }
    const { column, row } = position;
    const node = new FormulaNode(
      { arrayRange: createRange(position), formula, styleIndex: 0 },
      sheet,
      row,
      column,
    );
    node.tree = parseSafely(formula);

    return node;
  }

  values.update(workbook);

  if (workbook.hasOldValues || hasMissingValue(workbook)) {
    link();
    changedNodes = getNodes().filter(
      ({ cell, isVolatile }) =>
        workbook.hasOldValues || isVolatile || cell.value === undefined,
    );
    calculate();
  }

  return {
    evaluate: (formula, sheetId, position) => {
      const node = createLooseNode(formula, sheetId, position);
      node?.setResult(runNode(node));

      return node?.value;
    },
    getAreas: (formula, sheetId, position) => {
      const node = createLooseNode(formula, sheetId, position);

      try {
        return (
          node?.tree &&
          evaluator
            .locate(node, node.tree)
            .map(({ sheet, ...range }) => ({ range, sheetId: sheet.sheet.id }))
        );
      } catch {
        return undefined;
      }
    },
    getFilledRange: (sheetId, { column, row }) => {
      const node = values.sheets.get(sheetId)?.nodes.get(row, column);

      return node &&
        (!isSingleCell(node.range) || (node.isDynamic && node.isSpread))
        ? node.range
        : undefined;
    },
    getValue: (sheetId, { column, row }) => {
      const sheet = values.sheets.get(sheetId);
      const node = sheet?.getNode(row, column);

      return node
        ? node.getValueAt(row, column)
        : sheet?.getCell(row, column)?.value;
    },
    hasIntersection: (sheetId, { column, row }) => {
      if (!isLinked) {
        link();
      }
      const node = values.sheets.get(sheetId)?.nodes.get(row, column);

      return (
        node?.isSpread === true && !node.isDynamic && !node.cell.arrayRange
      );
    },
    isOutdated: (sheetId, { column, row }) =>
      values.sheets.get(sheetId)?.getNode(row, column)?.isOutdated ?? false,
    update: (nextWorkbook) => {
      const { changes, hasHiddenChanges } = findCellChanges(
        workbook,
        nextWorkbook,
      );
      const previousSheets = [...values.sheets.values()];
      const changedNames = values.update(nextWorkbook);
      workbook = nextWorkbook;

      if (
        changes.length === 0 &&
        changedNames.size === 0 &&
        !hasHiddenChanges
      ) {
        return;
      }
      if (!isLinked) {
        link();
      }
      getNodes(
        previousSheets.filter(({ sheet }) => !values.sheets.has(sheet.id)),
      ).forEach(removeNode);

      for (const { cell, column, row, sheetId } of changes) {
        const sheet = values.sheets.get(sheetId);

        if (sheet) {
          changeCell(cell, sheet, row, column);
        }
      }
      if (changedNames.size > 0) {
        changeNames(changedNames);
      }
      changedNodes.push(...unreadNodes);

      if (hasHiddenChanges) {
        changedNodes = [
          ...changedNodes,
          ...getNodes().filter(({ isSubtotal }) => isSubtotal),
        ];
      }
      calculate();

      if (oldNodeCount > nodeCount + OLD_NODES_MAX) {
        values.sheets.forEach((sheet) => sheet.removeOldListeners());
        oldNodeCount = 0;
      }
    },
  };
}

/** Changes the cells filled by a formula, or removes them. */
function fillCells(node: FormulaNode, range: Range | undefined) {
  const { fillers } = node.sheet;

  forEachOtherCell(node, node.range, (row, column) => {
    if (fillers.get(row, column) === node) {
      fillers.delete(row, column);
    }
  });

  if (range) {
    forEachOtherCell(node, range, (row, column) =>
      fillers.set(row, column, node),
    );
    node.range = range;
  }
}

/** Calls back for the formulas and the ranges that depend on another one. */
function forEachListener(node: Node, callback: (listener: Node) => void) {
  if (!(node instanceof FormulaNode)) {
    node.listeners.forEach((listener) => {
      if (!listener.isRemoved) {
        callback(listener);
      }
    });
    return;
  }
  const { bottom, left, right, top } = node.waitedRange;

  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      node.sheet.forEachListener(row, column, callback);
    }
  }
}

function forEachOtherCell(
  node: FormulaNode,
  { bottom, left, right, top }: Range,
  callback: (row: number, column: number) => void,
) {
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      if (row !== node.row || column !== node.column) {
        callback(row, column);
      }
    }
  }
}

/** Undefined if it goes out of the sheet. */
function getResultRange(
  { column, row }: FormulaNode,
  result: Matrix | Scalar,
): Range | undefined {
  const bottom = row + (isMatrix(result) ? result.length : 1) - 1;
  const right = column + (isMatrix(result) ? result[0].length : 1) - 1;

  return bottom < ROWS_MAX && right < COLUMNS_MAX
    ? { bottom, left: column, right, top: row }
    : undefined;
}

/** Whether the value of a formula is not in the file, or depends on the current time. */
function hasMissingValue({ names, sheets }: Workbook): boolean {
  if (names.some(({ formula }) => CURRENT_TIME.test(formula))) {
    return true;
  }
  for (const { rows } of sheets) {
    for (const { cells } of rows.values()) {
      for (const { formula, value } of cells.values()) {
        if (
          formula !== undefined &&
          (value === undefined || CURRENT_TIME.test(formula))
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

/** Whether something else is in the cells that a formula would fill. */
function hasObstacle(node: FormulaNode, range: Range): boolean {
  const { cell, sheet } = node;
  const { arrayRange } = cell;
  let isFound = false;

  forEachOtherCell(node, range, (row, column) => {
    const other = sheet.getCell(row, column);
    const filler = sheet.fillers.get(row, column);
    const isOwn = arrayRange && isInRange(arrayRange, { column, row });

    isFound ||=
      (filler !== undefined && filler !== node) ||
      other?.formula !== undefined ||
      (other?.value !== undefined && !isOwn);
  });
  return isFound;
}

function isSame(value: Scalar, otherValue: Scalar): boolean {
  return isError(value) && isError(otherValue)
    ? value.error === otherValue.error
    : value === otherValue;
}
