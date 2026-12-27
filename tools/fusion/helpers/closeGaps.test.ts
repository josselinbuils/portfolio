import { describe, expect, it } from 'vitest';

import { type Point2, type SketchShape } from '@/apps/CADEditor/types/Feature';

import { closeGaps } from './closeGaps';

describe('closeGaps', () => {
  const createEdge = (points: Point2[], index: number): SketchShape => ({
    isDrawn: true,
    points,
    source: { bodyId: 'extrude-1', center: [0, 0, 0], count: 12, index },
    type: 'line',
  });
  const first = createEdge(
    [
      [0, 0],
      [10, 5],
    ],
    0,
  );

  it('draws the shape that does not start where the previous one ends', () => {
    const shapes = [
      first,
      createEdge(
        [
          [10.0000004, 5.0000002],
          [20, 0],
        ],
        1,
      ),
    ];

    expect(closeGaps(shapes)).toEqual([
      first,
      {
        points: [
          [10, 5],
          [20, 0],
        ],
        type: 'line',
      },
    ]);
  });

  it.each([
    ['touch each other', 1e-9],
    ['are apart', 1e-3],
  ])('keeps the shapes that %s', (_, gap) => {
    const shapes = [
      first,
      createEdge(
        [
          [10 + gap, 5],
          [20, 0],
        ],
        1,
      ),
    ];

    expect(closeGaps(shapes)).toEqual(shapes);
  });
});
