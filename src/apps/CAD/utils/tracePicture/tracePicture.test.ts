import { describe, expect, it } from 'vitest';

import { type SketchShape } from '../../types/Feature';
import { getPictureShapes } from '../pictureShapes';
import { getArea, getSides } from '../sketchSides';
import { type Pixels } from './createField';
import { tracePicture } from './tracePicture';

const SAMPLES = 8;

/** Smooth like a drawing: each pixel tells which part of it is in the shape. */
function draw(
  width: number,
  height: number,
  isIn: (x: number, y: number) => boolean,
  toColor = (share: number) => [0, 0, 0, 255 * share],
): Pixels {
  const steps = Array.from(
    { length: SAMPLES },
    (_, index) => (index + 0.5) / SAMPLES - 0.5,
  );
  const data = Array.from({ length: width * height }, (_, index) => {
    const x = index % width;
    const y = (index - x) / width;
    const count = steps
      .flatMap((dx) => steps.map((dy) => isIn(x + dx, y + dy)))
      .filter(Boolean).length;

    return toColor(count / SAMPLES ** 2);
  });
  return { data: new Uint8ClampedArray(data.flat()), height, width };
}

function isInCircle(x: number, y: number, radius: number): boolean {
  return Math.hypot(x - 100, y - 100) < radius;
}

/** Shapes in pixels. */
function trace(pixels: Pixels, width: number): SketchShape[] {
  return getPictureShapes({
    ...tracePicture(pixels),
    points: [
      [0, 0],
      [width, 0],
    ],
    type: 'picture',
  });
}

describe('tracePicture', () => {
  it('draws the straight sides of what is not transparent, up to its corners', () => {
    const pixels = draw(
      120,
      90,
      (x, y) => x > 19.5 && x < 99.5 && y > 29.5 && y < 69.5,
    );
    const { outlines, ratio } = tracePicture(pixels);

    expect(ratio).toBeCloseTo(0.5, 2);
    expect(outlines).toHaveLength(1);
    expect(outlines[0].corners).toEqual([0, 1, 2, 3]);

    const [shape] = trace(pixels, 80);

    expect(getSides(shape).map(({ controls }) => controls)).toEqual(
      Array(4).fill(undefined),
    );
    expect(getArea(shape)).toBeCloseTo(80 * 40, -1);
  });

  it('draws the same way up', () => {
    // The point of the triangle is at the top
    const { outlines, ratio } = tracePicture(
      draw(100, 100, (x, y) => y < 80 && y - 20 > 2 * Math.abs(x - 50)),
    );
    const top = outlines[0].points.reduce((a, b) => (a[1] > b[1] ? a : b));

    expect(ratio).toBeCloseTo(1, 1);
    expect(top[0]).toBeCloseTo(0.5, 1);
    expect(outlines[0].points.filter(([, y]) => y < 0.1)).toHaveLength(2);
  });

  it('draws a round shape with a single smooth curve, and its hole', () => {
    const shapes = trace(
      draw(200, 200, (x, y) => isInCircle(x, y, 80) && !isInCircle(x, y, 30)),
      160,
    );
    const areas = shapes.map(getArea).sort((a, b) => b - a);

    expect(areas).toHaveLength(2);
    expect(areas[0] / (Math.PI * 80 ** 2)).toBeCloseTo(1, 2);
    expect(areas[1] / (Math.PI * 30 ** 2)).toBeCloseTo(1, 1);

    for (const { corners, points } of tracePicture(
      draw(200, 200, (x, y) => isInCircle(x, y, 80)),
    ).outlines) {
      expect(corners).toEqual([]);
      expect(points.length).toBeLessThan(12);
    }
  });

  it('gives the width of the curves, not the one of their points', () => {
    // Its widest places are not where the curve starts, nor at a regular distance
    const { outlines, ratio } = tracePicture(
      draw(
        200,
        200,
        (x, y) =>
          ((x - 100 + (y - 100) / 2) / 60) ** 2 + ((y - 100) / 50) ** 2 < 1,
      ),
    );
    const width = 2 * Math.hypot(60, 25);
    const [shape] = getPictureShapes({
      outlines,
      points: [
        [0, 0],
        [width, 0],
      ],
      ratio,
      type: 'picture',
    });

    expect(ratio).toBeCloseTo(100 / width, 2);
    // Within the third of a pixel
    expect(Math.abs(getArea(shape) / (Math.PI * 60 * 50) - 1)).toBeLessThan(
      0.01,
    );
  });

  it('leaves out the background of a picture that is not transparent', () => {
    const isIn = (x: number, y: number) => isInCircle(x, y, 60);
    const [transparent, opaque] = [
      undefined,
      // Yellow on white
      (share: number) => [255, 255 - 40 * share, 255 - 205 * share, 255],
    ].map((toColor) => trace(draw(200, 200, isIn, toColor), 120));

    expect(opaque).toHaveLength(1);
    expect(getArea(opaque[0]) / getArea(transparent[0])).toBeCloseTo(1, 1);
  });

  it('ignores the spots, and tells when there is nothing else', () => {
    const isSpot = (x: number, y: number) =>
      Math.abs(x - 10) < 1 && Math.abs(y - 10) < 1;

    expect(
      tracePicture(
        draw(200, 200, (x, y) => isInCircle(x, y, 60) || isSpot(x, y)),
      ).outlines,
    ).toHaveLength(1);
    expect(() => tracePicture(draw(200, 200, isSpot))).toThrow(
      'There is nothing to trace',
    );
    expect(() =>
      tracePicture(
        draw(
          50,
          50,
          () => true,
          () => [9, 9, 9, 255],
        ),
      ),
    ).toThrow('There is nothing to trace');
  });

  it('refuses what has too many details', () => {
    expect(() =>
      tracePicture(draw(400, 400, (x, y) => x % 8 < 4 && y % 8 < 4)),
    ).toThrow('too many details');
  });
});
