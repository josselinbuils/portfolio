import { describe, expect, it } from 'vitest';

import { type FormField } from '../../../types/FormField';
import { sortFields } from './sortFields';

describe('sortFields', () => {
  const createItem = (
    label: string,
    x: number,
    y: number,
    structurePosition: number[] = [],
  ) => ({
    field: {
      box: { height: 20, width: 80, x, y },
      defaultValue: '',
      hasBorder: false,
      id: 1,
      isReadOnly: false,
      isRequired: false,
      label,
      name: label,
      pageId: 0,
      type: 'button',
      widgetId: 1,
    } satisfies FormField,
    structurePosition,
  });

  const items = [
    createItem('bottom right', 200, 104, [1, 2]),
    createItem('top left', 0, 3, [0]),
    createItem('outside', 400, 0),
    createItem('bottom left', 0, 100, [1, 2, 0]),
    createItem('top right', 200, 0, [1]),
  ];

  it.each([
    ['', ['bottom right', 'top left', 'outside', 'bottom left', 'top right']],
    ['C', ['top left', 'bottom left', 'top right', 'bottom right', 'outside']],
    ['R', ['top left', 'top right', 'outside', 'bottom left', 'bottom right']],
    ['S', ['top left', 'top right', 'bottom right', 'bottom left', 'outside']],
  ])('follows the order "%s"', (order, labels) => {
    expect(sortFields(items, order).map(({ label }) => label)).toEqual(labels);
  });
});
