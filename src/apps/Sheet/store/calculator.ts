import {
  type Calculator,
  createCalculator,
} from '../formulas/createCalculator';
import { type OpenedFile } from '../types/OpenedFile';
import {
  type CellValue,
  type GetValue,
  type Position,
  type Range,
  type Workbook,
} from '../types/Workbook';

let calculator: Calculator;
let calculatedFile: OpenedFile | undefined;

/** Makes the values of a document current. */
export function calculate({
  file,
  workbook,
}: {
  file: OpenedFile;
  workbook: Workbook;
}): void {
  if (file === calculatedFile) {
    calculator.update(workbook);
  } else {
    calculator = createCalculator(workbook);
    calculatedFile = file;
  }
}

/** Value that a formula would have in a cell. */
export function evaluate(
  formula: string,
  sheetId: string,
  position: Position,
): CellValue | undefined {
  return calculator.evaluate(formula, sheetId, position);
}

/** Cells that a formula refers to, nothing if it cannot be calculated. */
export function getAreas(
  formula: string,
  sheetId: string,
  position: Position,
): { range: Range; sheetId: string }[] | undefined {
  return calculator.getAreas(formula, sheetId, position);
}

/** The one of the current document. */
export function getCalculator(): Calculator {
  return calculator;
}

/** Cells filled by the formula of a cell, unless it is an ordinary one. */
export function getFilledRange(
  sheetId: string,
  position: Position,
): Range | undefined {
  return calculator.getFilledRange(sheetId, position);
}

export const getValue: GetValue = (sheetId, position) =>
  calculator.getValue(sheetId, position);

/** Whether an ordinary formula takes the value of its own row or column in a range. */
export function hasIntersection(sheetId: string, position: Position): boolean {
  return calculator.hasIntersection(sheetId, position);
}

/** Whether the value of a formula is the one of the file, as the app cannot calculate it. */
export function isOutdated(sheetId: string, position: Position): boolean {
  return calculator.isOutdated(sheetId, position);
}
