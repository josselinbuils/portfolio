import { type Point2 } from '../types/Feature';

/** The angles are in radians. */
export type Arc = {
  center: Point2;
  radius: number;
  /** Direction of its first point from the center. */
  start: number;
  /** Positive when it is counterclockwise. */
  sweep: number;
};

/** Distance to the line of its ends below which a point does not make an arc. */
const HEIGHT_MIN = 1e-3;

/** The height is the one of the arc above the line of its ends, positive on its left. */
export function getArc([start, end]: Point2[], height: number): Arc {
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const length = Math.hypot(dx, dy) || 1;
  const offset = (height ** 2 - length ** 2 / 4) / (2 * height);
  const center: Point2 = [
    (start[0] + end[0]) / 2 - (offset * dy) / length,
    (start[1] + end[1]) / 2 + (offset * dx) / length,
  ];

  return {
    center,
    radius: Math.abs(height - offset),
    start: Math.atan2(start[1] - center[1], start[0] - center[0]),
    sweep: -4 * Math.atan((2 * height) / length),
  };
}

/** Undefined when the three points are on a line. */
export function getArcHeight(
  [start, end]: Point2[],
  through: Point2,
): number | undefined {
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const length = Math.hypot(dx, dy) || 1;
  // Position of the point from the middle of the ends, along their line and beside it
  const [x, y] = [
    through[0] - (start[0] + end[0]) / 2,
    through[1] - (start[1] + end[1]) / 2,
  ];
  const along = (x * dx + y * dy) / length;
  const beside = (y * dx - x * dy) / length;

  if (Math.abs(beside) < HEIGHT_MIN) {
    return;
  }
  const offset = (along ** 2 + beside ** 2 - length ** 2 / 4) / (2 * beside);

  return offset + Math.sign(beside) * Math.hypot(length / 2, offset);
}

/** The ratio goes from 0 at its first point to 1 at the last one. */
export function getArcPoint(
  { center: [x, y], radius, start, sweep }: Arc,
  ratio: number,
): Point2 {
  const angle = start + ratio * sweep;

  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
}

/** Ratio of the point of the arc in the direction of a point, above 1 when it is beyond the ends. */
export function getArcRatio(
  { center, start, sweep }: Arc,
  point: Point2,
): number {
  const turn = 2 * Math.PI;
  const angle = Math.atan2(point[1] - center[1], point[0] - center[0]) - start;
  const covered = (((Math.sign(sweep) * angle) % turn) + turn) % turn;

  return covered / Math.abs(sweep);
}
