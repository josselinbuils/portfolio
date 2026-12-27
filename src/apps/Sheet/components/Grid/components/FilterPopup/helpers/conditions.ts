import { type FormatOptions } from '../../../../../formats/formatValue';
import { getInputText } from '../../../../../formats/getInputText';
import { parseInput } from '../../../../../formats/parseInput';
import { isPlainNumber } from '../../../../../formulas/helpers/values';
import {
  type FilterCriterion,
  type FilterOperator,
} from '../../../../../types/Filter';

export type Condition = {
  kind: ConditionKind;
  /** As they are typed, the second one only for `between`. */
  texts: [string, string];
};

export type ConditionKind =
  | 'between'
  | 'contains'
  | 'endsWith'
  | 'notContains'
  | 'startsWith'
  | FilterOperator;

export const CONDITIONS: readonly { label: string; value: ConditionKind }[] = [
  { label: 'Contains', value: 'contains' },
  { label: 'Does not contain', value: 'notContains' },
  { label: 'Starts with', value: 'startsWith' },
  { label: 'Ends with', value: 'endsWith' },
  { label: 'Is', value: 'equal' },
  { label: 'Is not', value: 'notEqual' },
  { label: 'Is greater than', value: 'greaterThan' },
  { label: 'Is at least', value: 'greaterThanOrEqual' },
  { label: 'Is less than', value: 'lessThan' },
  { label: 'Is at most', value: 'lessThanOrEqual' },
  { label: 'Is between', value: 'between' },
];

/** Around the text, where the stars stand for anything. */
const PATTERNS: Partial<
  Record<
    ConditionKind,
    { end: string; operator: FilterOperator; start: string }
  >
> = {
  contains: { end: '*', operator: 'equal', start: '*' },
  endsWith: { end: '', operator: 'equal', start: '*' },
  notContains: { end: '*', operator: 'notEqual', start: '*' },
  startsWith: { end: '*', operator: 'equal', start: '' },
};

export function createConditionCriterion(
  { kind, texts: [first, second] }: Condition,
  options: FormatOptions,
): FilterCriterion {
  const pattern = PATTERNS[kind];

  /** The dates and the numbers do not depend on the language of the visitor. */
  function getFileText(text: string): string {
    const { value } = parseInput(text, options);

    return typeof value === 'number' ? String(value) : text;
  }

  return {
    comparisons: pattern
      ? [
          {
            operator: pattern.operator,
            value: `${pattern.start}${first.replaceAll(/[*?~]/g, '~$&')}${pattern.end}`,
          },
        ]
      : kind === 'between'
        ? [
            { operator: 'greaterThanOrEqual', value: getFileText(first) },
            { operator: 'lessThanOrEqual', value: getFileText(second) },
          ]
        : [{ operator: kind as FilterOperator, value: getFileText(first) }],
    needsAll: kind === 'between',
    type: 'comparisons',
  };
}

/** Undefined if it has no equivalent here. */
export function readCondition(
  criterion: FilterCriterion | undefined,
  /** Of the cells of the column. */
  format: string,
  options: FormatOptions,
): Condition | undefined {
  if (criterion?.type !== 'comparisons') {
    return undefined;
  }
  const [first, second] = criterion.comparisons;

  function getTypedText(value: string): string {
    return isPlainNumber(value)
      ? getInputText(Number(value), format, options)
      : value.trim();
  }

  if (criterion.comparisons.length > 1) {
    return criterion.needsAll &&
      first.operator === 'greaterThanOrEqual' &&
      second.operator === 'lessThanOrEqual'
      ? {
          kind: 'between',
          texts: [getTypedText(first.value), getTypedText(second.value)],
        }
      : undefined;
  }
  const { end, start, text } =
    /^(?<start>\*?)(?<text>(?:[^*?~]|~[*?~])+)(?<end>\*?)$/.exec(first.value)
      ?.groups ?? {};
  const pattern = CONDITIONS.find(({ value: kind }) => {
    const item = PATTERNS[kind];

    return (
      item?.operator === first.operator &&
      item.start === start &&
      item.end === end
    );
  });

  return pattern
    ? {
        kind: pattern.value,
        texts: [text.replaceAll(/~([*?~])/g, '$1'), ''],
      }
    : { kind: first.operator, texts: [getTypedText(first.value), ''] };
}
