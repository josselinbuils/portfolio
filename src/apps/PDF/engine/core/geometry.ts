import { type Box, type Frame, type Point } from '../../types/Geometry';

/**
 * Two spaces are used. The one of the page goes up, from anywhere: it is the
 * one of the file and of PDFium. The shown one goes down from the top left
 * corner of the page as it is seen: it is the one of everything that crosses
 * the worker.
 */

/** Transforms x and y into ax + cy + e and bx + dy + f. */
export type Matrix = [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];

/** What is left visible of a page, in its own space. */
export type PageBox = {
  bottom: number;
  left: number;
  right: number;
  top: number;
};

/** Smallest upright box around a frame. */
export function getFrameBox(frame: Frame): Box {
  return getPointsBox(getFrameCorners(frame));
}

/** Clockwise from the top left corner. */
export function getFrameCorners(frame: Frame): Point[] {
  const matrix = getFrameMatrix(frame);

  return [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ].map((corner) => transformPoint(matrix, corner));
}

/**
 * Puts the square from 0, 0 to 1, 1 on the frame. The matrix that takes one
 * frame to another one is therefore
 * `multiply(invert(getFrameMatrix(from)), getFrameMatrix(to))`.
 */
export function getFrameMatrix({ angle, height, width, x, y }: Frame): Matrix {
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);

  return [cos * width, sin * width, -sin * height, cos * height, x, y];
}

/** From the space of the page to the shown one. `rotation` is a number of clockwise quarter turns. */
export function getPageMatrix(
  { bottom, left, right, top }: PageBox,
  rotation: number,
  unit: number,
): Matrix {
  const matrices: Matrix[] = [
    [1, 0, 0, -1, -left, top],
    [0, 1, 1, 0, -bottom, -left],
    [-1, 0, 0, 1, right, -bottom],
    [0, -1, -1, 0, top, right],
  ];
  return multiply(matrices[rotation], [unit, 0, 0, unit, 0, 0]);
}

export function getPointsBox(points: Point[]): Box {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);

  return { height: Math.max(...ys) - y, width: Math.max(...xs) - x, x, y };
}

export function invert([a, b, c, d, e, f]: Matrix): Matrix {
  const determinant = a * d - b * c;

  return [
    d / determinant,
    -b / determinant,
    -c / determinant,
    a / determinant,
    (c * f - d * e) / determinant,
    (b * e - a * f) / determinant,
  ];
}

/** The transformation that applies `first`, then `second`. */
export function multiply(first: Matrix, second: Matrix): Matrix {
  const [a, b, c, d, e, f] = second;

  return [
    first[0] * a + first[1] * c,
    first[0] * b + first[1] * d,
    first[2] * a + first[3] * c,
    first[2] * b + first[3] * d,
    first[4] * a + first[5] * c + e,
    first[4] * b + first[5] * d + f,
  ];
}

/** The frame that has these corners, given in any space with a matrix to the shown one. */
export function toFrame(
  matrix: Matrix,
  topLeft: Point,
  topRight: Point,
  bottomLeft: Point,
): Frame {
  const { x, y } = transformPoint(matrix, topLeft);
  const right = transformPoint(matrix, topRight);
  const bottom = transformPoint(matrix, bottomLeft);

  return {
    angle: (Math.atan2(right.y - y, right.x - x) * 180) / Math.PI,
    height: Math.hypot(bottom.x - x, bottom.y - y),
    width: Math.hypot(right.x - x, right.y - y),
    x,
    y,
  };
}

export function transformPoint(
  [a, b, c, d, e, f]: Matrix,
  { x, y }: Point,
): Point {
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}
