import { describe, expect, it } from 'vitest';

import { type ConditionalRule } from '../../../types/ConditionalFormat';
import { createRule, describeRule, NEW_DRAFT, readDraft } from './drafts';

describe('drafts', () => {
  const style = { isBold: true };
  /** Without the first letter that `parseOperand` adds. */
  const getOperandText = (formula: string) => formula.slice(1);
  const parseOperand = (text: string) => `!${text}`;

  it.each<[string, ConditionalRule]>([
    [
      'Is between 1 and 5',
      {
        formulas: ['!1', '!5'],
        operator: 'between',
        style,
        type: 'comparison',
      },
    ],
    [
      'Contains tea',
      { operator: 'containsText', style, text: 'tea', type: 'text' },
    ],
    [
      '20% lowest',
      { count: 20, isBottom: true, isPercent: true, style, type: 'rank' },
    ],
    ['Found once', { isUnique: true, style, type: 'duplicates' }],
    ['Data bar', { color: '#ff0000', hidesValue: true, type: 'dataBar' }],
    [
      'Color scale',
      {
        points: [
          { color: '#ff0000', type: 'min' },
          { color: '#00ff00', formula: 'A1', type: 'number' },
        ],
        type: 'colorScale',
      },
    ],
  ])('reads and writes %s', (description, rule) => {
    const draft = readDraft(rule, getOperandText);

    expect(describeRule(rule, getOperandText)).toBe(description);
    expect(draft && createRule(draft, parseOperand)).toEqual(rule);
  });

  it('waits for what is missing, and refuses what makes no sense', () => {
    expect(createRule(NEW_DRAFT, parseOperand)).toBeUndefined();
    expect(() =>
      createRule(
        { ...NEW_DRAFT, kind: 'rank', texts: ['0', ''] },
        parseOperand,
      ),
    ).toThrow('from 1 to 1000');
  });

  it('leaves the other kinds of the files', () => {
    const rules: ConditionalRule[] = [
      { formula: 'A1=""', label: 'Blank', style, type: 'formula' },
      { color: '#ff0000', hasLimits: true, hidesValue: false, type: 'dataBar' },
      { type: 'unknown' },
    ];

    expect(rules.map((rule) => readDraft(rule, getOperandText))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});
