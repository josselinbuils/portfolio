import { describe, expect, it } from 'vitest';

import {
  type Condition,
  createConditionCriterion,
  readCondition,
} from './conditions';

describe('conditions', () => {
  const options = { locale: 'fr-FR', usesDates1904: false };

  it.each<[Condition, string[], format?: string]>([
    [{ kind: 'contains', texts: ['a*b~', ''] }, ['*a~*b~~*']],
    [{ kind: 'startsWith', texts: ['12', ''] }, ['12*']],
    [{ kind: 'endsWith', texts: ['z', ''] }, ['*z']],
    [{ kind: 'notContains', texts: ['?', ''] }, ['*~?*']],
    [{ kind: 'equal', texts: ['a*b', ''] }, ['a*b']],
    [{ kind: 'greaterThan', texts: ['1,5', ''] }, ['1.5']],
    [
      { kind: 'between', texts: ['05/03/2024', '06/03/2024'] },
      ['45356', '45357'],
      'mm-dd-yy',
    ],
  ])('writes %o and reads it again', (condition, values, format = '0') => {
    const criterion = createConditionCriterion(condition, options);

    expect(criterion).toMatchObject({
      comparisons: values.map((value) => ({ value })),
    });
    expect(readCondition(criterion, format, options)).toEqual(condition);
  });

  it('leaves the ones that it cannot show', () => {
    expect(
      readCondition(
        {
          comparisons: [
            { operator: 'lessThan', value: '1' },
            { operator: 'greaterThan', value: '5' },
          ],
          needsAll: false,
          type: 'comparisons',
        },
        '0',
        options,
      ),
    ).toBeUndefined();
  });
});
