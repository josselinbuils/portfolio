import { type Matrix, toFrame } from '../../engine/core/geometry';
import { type Frame, type Point } from '../../types/Geometry';
import { type WordPlace } from '../Tesseract';

/** As high as the whole row, for the words of a line to be selected as one. `matrix` goes from the picture to the page. */
export function getWordFrame(
  { baseline, box, row }: WordPlace,
  matrix: Matrix,
): Frame {
  // Some rows go up or down, such as the title of an axis
  const quarters = baseline.has_baseline
    ? Math.round(
        Math.atan2(baseline.y1 - baseline.y0, baseline.x1 - baseline.x0) /
          (Math.PI / 2),
      )
    : 0;
  const along = {
    x: Math.round(Math.cos((quarters * Math.PI) / 2)),
    y: Math.round(Math.sin((quarters * Math.PI) / 2)),
  };
  const up = { x: along.y, y: -along.x };
  const corners = [
    { x: box.x0, y: box.y0 },
    { x: box.x1, y: box.y1 },
  ];
  const ends = corners.map((corner) => project(corner, along));
  const heights = corners.map((corner) => project(corner, up));
  const base = project(
    {
      x: (baseline.x0 + baseline.x1) / 2,
      y: (baseline.y0 + baseline.y1) / 2,
    },
    up,
  );
  const hasRow = baseline.has_baseline && row.row_height > 0;
  const bottom = hasRow ? base + row.descenders : Math.min(...heights);
  const top = hasRow ? bottom + row.row_height : Math.max(...heights);
  const toPoint = (end: number, height: number): Point => ({
    x: along.x * end + up.x * height,
    y: along.y * end + up.y * height,
  });

  return toFrame(
    matrix,
    toPoint(Math.min(...ends), top),
    toPoint(Math.max(...ends), top),
    toPoint(Math.min(...ends), bottom),
  );
}

function project(point: Point, axis: Point): number {
  return point.x * axis.x + point.y * axis.y;
}
