import { DATE_FUNCTIONS } from './dates';
import { type FunctionDefinition } from './define';
import { FINANCIAL_FUNCTIONS } from './finance';
import { INFORMATION_FUNCTIONS } from './information';
import { LOGICAL_FUNCTIONS } from './logic';
import { LOOKUP_FUNCTIONS } from './lookup';
import { MATH_FUNCTIONS } from './math';
import { STATISTICAL_FUNCTIONS } from './statistics';
import { SUBTOTAL_FUNCTIONS } from './subtotals';
import { TEXT_FUNCTIONS } from './text';

export const DEFINITIONS: ReadonlyMap<string, FunctionDefinition> = new Map(
  [
    DATE_FUNCTIONS,
    FINANCIAL_FUNCTIONS,
    INFORMATION_FUNCTIONS,
    LOGICAL_FUNCTIONS,
    LOOKUP_FUNCTIONS,
    MATH_FUNCTIONS,
    STATISTICAL_FUNCTIONS,
    SUBTOTAL_FUNCTIONS,
    TEXT_FUNCTIONS,
  ].flatMap((definitions) => Object.entries(definitions)),
);

/** By its name in uppercase, without prefix. */
export function getFunction(name: string): FunctionDefinition | undefined {
  return DEFINITIONS.get(name);
}
