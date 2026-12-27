import { type CellStyle } from '../../../types/CellStyle';
import {
  type ComparisonOperator,
  type ConditionalRule,
  type ScalePoint,
  type TextOperator,
} from '../../../types/ConditionalFormat';

/** What the form of a rule holds, even for the kinds that are not chosen. */
export type Draft = {
  color: string;
  hidesValue: boolean;
  isPercent: boolean;
  kind: DraftKind;
  operator: string;
  points: readonly (ScalePoint & { color: string })[];
  style: Partial<CellStyle>;
  /** As they are typed. */
  texts: readonly string[];
};

export type DraftKind = Exclude<ConditionalRule['type'], 'iconSet' | 'unknown'>;

type Option<T> = { label: string; value: T };

export const KINDS: readonly Option<DraftKind>[] = [
  { label: 'Value', value: 'comparison' },
  { label: 'Text', value: 'text' },
  { label: 'Duplicates', value: 'duplicates' },
  { label: 'Highest or lowest', value: 'rank' },
  { label: 'Formula', value: 'formula' },
  { label: 'Color scale', value: 'colorScale' },
  { label: 'Data bar', value: 'dataBar' },
];
export const MIDDLE_POINT = {
  color: '#f9f4d2',
  type: 'percentile',
  value: 50,
} as const;
export const NEW_DRAFT: Draft = {
  color: '#73a0d3',
  hidesValue: false,
  isPercent: false,
  kind: 'comparison',
  operator: 'greaterThan',
  points: [
    { color: '#ffffff', type: 'min' },
    { color: '#73d3a3', type: 'max' },
  ],
  style: { color: '#8c2121', fill: '#f9d2d2' },
  texts: ['', ''],
};

const COMPARISONS: readonly Option<ComparisonOperator>[] = [
  { label: 'Is greater than', value: 'greaterThan' },
  { label: 'Is at least', value: 'greaterThanOrEqual' },
  { label: 'Is less than', value: 'lessThan' },
  { label: 'Is at most', value: 'lessThanOrEqual' },
  { label: 'Is between', value: 'between' },
  { label: 'Is not between', value: 'notBetween' },
  { label: 'Is', value: 'equal' },
  { label: 'Is not', value: 'notEqual' },
];
const TEXT_TESTS: readonly Option<TextOperator>[] = [
  { label: 'Contains', value: 'containsText' },
  { label: 'Does not contain', value: 'notContainsText' },
  { label: 'Starts with', value: 'beginsWith' },
  { label: 'Ends with', value: 'endsWith' },
];

/** The first one is taken when the kind is chosen. */
export const OPERATORS: Partial<Record<DraftKind, readonly Option<string>[]>> =
  {
    comparison: COMPARISONS,
    duplicates: [
      { label: 'Found several times', value: 'several' },
      { label: 'Found once', value: 'once' },
    ],
    rank: [
      { label: 'Highest', value: 'highest' },
      { label: 'Lowest', value: 'lowest' },
    ],
    text: TEXT_TESTS,
  };
const RANK_MAX = 1000;

/**
 * Undefined while a field is empty.
 * @throws when what is typed makes no sense.
 */
export function createRule(
  draft: Draft,
  parseOperand: (text: string) => string,
): ConditionalRule | undefined {
  const { color, hidesValue, isPercent, kind, operator, points, style } = draft;
  const texts = draft.texts.slice(0, getFieldLabels(draft).length);

  if (texts.some((text) => text.trim() === '')) {
    return undefined;
  }
  switch (kind) {
    case 'colorScale':
      return { points, type: kind };
    case 'comparison':
      return {
        formulas: texts.map(parseOperand),
        operator: operator as ComparisonOperator,
        style,
        type: kind,
      };
    case 'dataBar':
      return { color, hidesValue, type: kind };
    case 'duplicates':
      return { isUnique: operator === 'once', style, type: kind };
    case 'formula':
      return {
        formula: parseOperand(texts[0].replace(/^\s*=?/, '=')),
        style,
        type: kind,
      };
    case 'rank': {
      const count = Number(texts[0]);
      const max = isPercent ? 100 : RANK_MAX;

      if (!Number.isInteger(count) || count < 1 || count > max) {
        throw new Error(`Type a number from 1 to ${max}.`);
      }
      return {
        count,
        isBottom: operator === 'lowest',
        isPercent,
        style,
        type: kind,
      };
    }
    case 'text':
      return {
        operator: operator as TextOperator,
        style,
        text: texts[0],
        type: kind,
      };
  }
}

export function describeRule(
  rule: ConditionalRule,
  getOperandText: (formula: string) => string,
): string {
  switch (rule.type) {
    case 'colorScale':
      return 'Color scale';
    case 'comparison':
      return `${getLabel(COMPARISONS, rule.operator)} ${rule.formulas.map(getOperandText).join(' and ')}`;
    case 'dataBar':
      return 'Data bar';
    case 'duplicates':
      return rule.isUnique ? 'Found once' : 'Duplicates';
    case 'formula':
      return rule.label ?? `=${rule.formula}`;
    case 'iconSet':
      return 'Icons';
    case 'rank':
      return `${rule.count}${rule.isPercent ? '%' : ''} ${rule.isBottom ? 'lowest' : 'highest'}`;
    case 'text':
      return `${getLabel(TEXT_TESTS, rule.operator)} ${rule.text}`;
    case 'unknown':
      return 'Unknown rule, not shown';
  }
}

/** Of the fields to fill for the kind of rule. */
export function getFieldLabels({ kind, operator }: Draft): string[] {
  switch (kind) {
    case 'comparison':
      return /between/i.test(operator) ? ['From', 'To'] : ['Value'];
    case 'formula':
      return ['Formula'];
    case 'rank':
      return ['Number'];
    case 'text':
      return ['Text'];
    default:
      return [];
  }
}

/** Undefined for the kinds that can only be deleted. */
export function readDraft(
  rule: ConditionalRule,
  getOperandText: (formula: string) => string,
): Draft | undefined {
  const { type: kind } = rule;

  if (
    kind === 'iconSet' ||
    kind === 'unknown' ||
    (rule.type === 'dataBar' && rule.hasLimits) ||
    (rule.type === 'formula' && rule.label !== undefined)
  ) {
    return undefined;
  }
  const draft = {
    ...NEW_DRAFT,
    kind,
    ...('style' in rule && { style: rule.style }),
  };

  switch (rule.type) {
    case 'colorScale':
      return { ...draft, points: rule.points };
    case 'comparison': {
      const [first, second = ''] = rule.formulas.map(getOperandText);

      return { ...draft, operator: rule.operator, texts: [first, second] };
    }
    case 'dataBar':
      return { ...draft, color: rule.color, hidesValue: rule.hidesValue };
    case 'duplicates':
      return { ...draft, operator: rule.isUnique ? 'once' : 'several' };
    case 'formula':
      return { ...draft, texts: [`=${rule.formula}`, ''] };
    case 'rank':
      return {
        ...draft,
        isPercent: rule.isPercent,
        operator: rule.isBottom ? 'lowest' : 'highest',
        texts: [String(rule.count), ''],
      };
    case 'text':
      return { ...draft, operator: rule.operator, texts: [rule.text, ''] };
    default:
      return draft;
  }
}

function getLabel<T>(
  options: readonly Option<T>[],
  value: T,
): string | undefined {
  return options.find((option) => option.value === value)?.label;
}
