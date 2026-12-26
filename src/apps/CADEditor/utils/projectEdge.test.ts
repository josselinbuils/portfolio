import { describe, expect, it } from 'vitest';

import { type Point2, type Point3 } from '../types/Feature';
import { type Plane } from '../types/Model';
import { getProjectionKey, projectPoints } from './projectEdge';
import { getSplineControls } from './spline';

describe('projectPoints', () => {
  const TOP: Plane = { normal: [0, 0, 1], origin: [0, 0, 0] };
  const FRONT: Plane = { normal: [0, -1, 0], origin: [0, 0, 0] };

  /** Points along a curve, whose parameter goes from 0 to 1. */
  const sample = (getPoint: (ratio: number) => Point3, count = 60): Point3[] =>
    Array.from({ length: count + 1 }, (_, index) => getPoint(index / count));

  const createArc = (sweep: number, slope = 0) =>
    sample((ratio) => [
      5 * Math.cos(ratio * sweep),
      5 * Math.sin(ratio * sweep),
      slope * Math.sin(ratio * sweep),
    ]);

  it('gives a line, or nothing when it is seen from its end', () => {
    const points: Point3[] = [
      [1, 2, 3],
      [1, 2, 8],
    ];
    expect(projectPoints({ points }, FRONT)).toEqual({
      points: [
        [1, 3],
        [1, 8],
      ],
      type: 'line',
    });
    expect(projectPoints({ points }, TOP)).toBeUndefined();
  });

  it('gives a circle or an arc, however long it is', () => {
    expect(projectPoints({ points: createArc(2 * Math.PI) }, TOP)).toEqual({
      diameter: 10,
      type: 'circle',
      x: 0,
      y: 0,
    });
    expect(projectPoints({ points: createArc(Math.PI / 2) }, TOP)).toEqual({
      height: -1.4645,
      points: [
        [5, 0],
        [0, 5],
      ],
      type: 'arc',
    });
    expect(
      projectPoints({ points: createArc((3 * Math.PI) / 2) }, TOP),
    ).toEqual({
      height: -8.5355,
      points: [
        [5, 0],
        [0, -5],
      ],
      type: 'arc',
    });
  });

  it('gives the closed curve of a circle that is seen at an angle', () => {
    const points = sample((ratio) => [
      5 * Math.cos(2 * Math.PI * ratio),
      3 * Math.sin(2 * Math.PI * ratio),
      4 * Math.sin(2 * Math.PI * ratio),
    ]);
    const shape = projectPoints({ points }, TOP);

    expect(shape).toMatchObject({ isClosed: true, type: 'spline' });
    // It would go back on itself
    expect(
      projectPoints({ points }, { normal: [0, -0.8, 0.6], origin: [0, 0, 0] }),
    ).toMatchObject({ type: 'circle' });
    expect(
      projectPoints({ points }, { normal: [0, 0.6, 0.8], origin: [0, 0, 0] }),
    ).toBeUndefined();
  });

  it('finds the points of a spline again', () => {
    const splinePoints: Point2[] = [
      [0, 0],
      [10, 8],
      [22, 5],
      [30, 15],
    ];
    const points = getSplineControls(splinePoints).flatMap(
      ([first, second], part) =>
        sample((ratio) => {
          const weights = [
            (1 - ratio) ** 3,
            3 * ratio * (1 - ratio) ** 2,
            3 * ratio ** 2 * (1 - ratio),
            ratio ** 3,
          ];
          const [x, y] = [0, 1].map((axis) =>
            [splinePoints[part], first, second, splinePoints[part + 1]].reduce(
              (sum, point, index) => sum + weights[index] * point[axis],
              0,
            ),
          );
          return [x, y, 7];
        }, 20).slice(part > 0 ? 1 : 0),
    );
    const knots = splinePoints.map(([x, y]): Point3 => [x, y, 7]);

    expect(projectPoints({ knots, points }, TOP)).toEqual({
      points: splinePoints,
      type: 'spline',
    });
    expect(projectPoints({ points }, TOP)).toMatchObject({ type: 'spline' });
  });

  it('keeps the number of points of the previous projection', () => {
    const createEllipse = (height: number) =>
      sample((ratio) => [
        5 * Math.cos(2 * ratio),
        height * Math.sin(2 * ratio),
        0,
      ]);
    const previous = projectPoints({ points: createEllipse(4.5) }, TOP)!;
    const moved = projectPoints(
      { points: createEllipse(3) },
      TOP,
      1e9,
      previous,
    );

    expect(previous.type).toBe('spline');
    expect(moved?.type).toBe('spline');
    expect('points' in moved! && moved.points.length).toBe(
      'points' in previous && previous.points.length,
    );
  });

  it('refuses a corner, that no smooth curve can follow', () => {
    const points = [
      ...sample((ratio) => [5 * ratio, 5 * ratio ** 2, 0], 20),
      ...sample((ratio) => [5 + 5 * ratio, 5 - 4 * ratio, 0], 20).slice(1),
    ];
    expect(projectPoints({ points }, TOP)).toBeUndefined();
  });

  it('gives the same key to the edges that are on top of each other', () => {
    const points = createArc(2);
    const [shape, reversed, other] = [
      points,
      points.toReversed(),
      createArc(3),
    ].map((items) => getProjectionKey(projectPoints({ points: items }, TOP)!));

    expect(reversed).toBe(shape);
    expect(other).not.toBe(shape);
  });
});
