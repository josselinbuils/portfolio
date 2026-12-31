import { describe, expect, it } from 'vitest';

import { type Point2, type Point3 } from '../../../../../../../types/Feature';
import { getSizeLines } from './getSizeLines';

describe('getSizeLines', () => {
  const SIZE: Point3 = [100, 60, 20];

  it('leaves out the size that is seen from its end', () => {
    // From above
    const lines = getSizeLines(SIZE, ([x, y]) => [x + 200, 200 - y]);

    expect(lines.map(({ value }) => value)).toEqual([100, 60]);
    // Below the box, which ends at 230
    expect(lines[0].from).toEqual([
      [150, 230],
      [250, 230],
    ]);
    expect(lines[0].ends).toEqual([
      [150, 258],
      [250, 258],
    ]);
    expect(lines[0].label[1]).toBeGreaterThan(258);
  });

  it('puts the sizes outside the box, whatever its side', () => {
    for (let azimuth = 0.1; azimuth < 6; azimuth += 0.7) {
      const project = ([x, y, z]: Point3): Point2 => [
        x * Math.cos(azimuth) - y * Math.sin(azimuth),
        0.6 * (x * Math.sin(azimuth) + y * Math.cos(azimuth)) - 0.8 * z,
      ];
      const lines = getSizeLines(SIZE, project);
      expect(lines).toHaveLength(3);

      for (const { ends, from } of lines) {
        const [dx, dy] = [0, 1].map((axis) => ends[0][axis] - from[0][axis]);
        const getReach = ([x, y]: Point2) => x * dx + y * dy;
        const corners = [-50, 50].flatMap((x) =>
          [-30, 30].flatMap((y) =>
            [-10, 10].map((z) => getReach(project([x, y, z]))),
          ),
        );
        expect(getReach(from[0])).toBeCloseTo(Math.max(...corners));
      }
    }
  });
});
