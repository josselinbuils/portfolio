import { type PictureOutline, type Point2 } from '../../types/Feature';
import { getPathPoints, isArc } from '../paths';
import { getPictureShapes } from '../pictureShapes';
import { getPaths } from '../sketchSides';
import { createField, type Pixels } from './createField';
import { findContours } from './findContours';
import { fitContour } from './fitContour';

export type TracedPicture = {
  outlines: PictureOutline[];
  /** Height for a width of 1. */
  ratio: number;
};

/** Part of the picture under which a spot is only noise. */
const AREA_MIN_RATIO = 2e-5;
/** In pixels. */
const AREA_MIN = 9;
/** The kernel would take too long with more of them. */
const POINT_COUNT_MAX = 2000;
const PRECISION = 1e5;

/** Draws the outlines of what is in a picture, whose width becomes 1 from the left to the right of it. */
export function tracePicture(pixels: Pixels): TracedPicture {
  const areaMin = Math.max(
    AREA_MIN,
    AREA_MIN_RATIO * pixels.width * pixels.height,
  );
  const outlines = findContours(createField(pixels))
    .filter((contour) => getArea(contour) > areaMin)
    .map(fitContour);
  const pointCount = outlines.reduce(
    (count, { points }) => count + points.length,
    0,
  );

  if (pointCount === 0) {
    throw new Error('There is nothing to trace in this picture.');
  }
  if (pointCount > POINT_COUNT_MAX) {
    throw new Error(
      'This picture has too many details. A logo or a drawing with a plain or transparent background works better.',
    );
  }
  const points = getCurvePoints(outlines);
  const [left, right] = getRange(points.map(([x]) => x));
  const [top, bottom] = getRange(points.map(([, y]) => y));
  const width = right - left;
  const round = (value: number) =>
    Math.round((value / width) * PRECISION) / PRECISION;

  return {
    outlines: outlines.map((outline) => ({
      ...outline,
      // The pictures go down, unlike the sketches
      points: outline.points.map(([x, y]): Point2 => [
        round(x - left),
        round(bottom - y),
      ]),
    })),
    ratio: round(bottom - top),
  };
}

function getArea(points: Point2[]): number {
  return Math.abs(
    points.reduce((sum, [x, y], index) => {
      const [previousX, previousY] = points.at(index - 1)!;
      return sum + (previousX * y - previousY * x) / 2;
    }, 0),
  );
}

/** The curves go further than the points they are made of. */
function getCurvePoints(outlines: PictureOutline[]): Point2[] {
  return getPictureShapes({
    outlines,
    points: [
      [0, 0],
      [1, 0],
    ],
    ratio: 1,
    type: 'picture',
  })
    .flatMap(getPaths)
    .flatMap((path) => (isArc(path) ? [] : getPathPoints(path)));
}

function getRange(values: number[]): [number, number] {
  return values.reduce(
    ([min, max], value) => [Math.min(min, value), Math.max(max, value)],
    [Infinity, -Infinity],
  );
}
