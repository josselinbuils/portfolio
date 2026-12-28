import { describe, expect, it } from 'vitest';

import { createTree, type TreeNode } from './createTree';

describe('createTree', () => {
  function getTexts(nodes: readonly TreeNode[]): unknown[] {
    return nodes.map(({ branch, children, name, value }) =>
      children.length > 0
        ? [name, branch, value, getTexts(children)]
        : [name, branch, value],
    );
  }

  it('groups the values by level, from the largest one', () => {
    const rows: [string[], number][] = [
      [['Drinks', 'Hot', 'Milk'], 0],
      [['', '', 'Tea'], 2],
      [['', '', 'Coffee'], 5],
      [['', 'Cold', 'Water'], 3],
      [['Food', 'Bread', ''], 20],
      [['', 'Cheese', ''], -4],
    ];

    expect(
      getTexts(
        createTree(
          rows.map(([levels]) => ({ levels, text: '' })),
          rows.map(([, value]) => ({ text: '', value })),
        ),
      ),
    ).toEqual([
      ['Food', 1, 20, [['Bread', 1, 20]]],
      [
        'Drinks',
        0,
        10,
        [
          [
            'Hot',
            0,
            7,
            [
              ['Coffee', 0, 5],
              ['Tea', 0, 2],
            ],
          ],
          ['Cold', 0, 3, [['Water', 0, 3]]],
        ],
      ],
    ]);
  });
});
