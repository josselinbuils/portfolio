import {
  type ComparisonOperator,
  type ConditionalFormat,
} from '../types/ConditionalFormat';
import { getAddress } from './addresses';

const SIGNS: Partial<Record<ComparisonOperator, string>> = {
  equal: '=',
  greaterThan: '>',
  greaterThanOrEqual: '>=',
  lessThan: '<',
  lessThanOrEqual: '<=',
  notEqual: '<>',
};

/** Condition on the first cell, nothing for the rules that compare the cells with each other. */
export function getRuleFormula({
  ranges: [{ left, top }],
  rule,
}: ConditionalFormat): string | undefined {
  const cell = getAddress({ column: left, row: top });

  switch (rule.type) {
    case 'comparison': {
      const { formulas, operator } = rule;
      const [first, second] = formulas;

      if (operator === 'between') {
        return `AND(${cell}>=(${first}),${cell}<=(${second}))`;
      }
      return operator === 'notBetween'
        ? `OR(${cell}<(${first}),${cell}>(${second}))`
        : `${cell}${SIGNS[operator]}(${first})`;
    }
    case 'formula':
      return rule.formula;
    case 'text': {
      const text = quoteText(rule.text);

      switch (rule.operator) {
        case 'beginsWith':
          return `LEFT(${cell},LEN(${text}))=${text}`;
        case 'containsText':
          return `NOT(ISERROR(SEARCH(${text},${cell})))`;
        case 'endsWith':
          return `RIGHT(${cell},LEN(${text}))=${text}`;
        case 'notContainsText':
          return `ISERROR(SEARCH(${text},${cell}))`;
      }
    }
    // oxlint-disable-next-line no-fallthrough -- All the operators are above
    default:
      return undefined;
  }
}

export function quoteText(text: string): string {
  return `"${text.replaceAll('"', '""')}"`;
}
