const MILLIMETRES_PER_POINT = 25.4 / 72;
const POINTS_PER_INCH = 72;
/** In points. */
const TOLERANCE = 2;

/** Width and height of a page held upright, in points. */
const FORMATS = [
  { height: 1191, isMetric: true, name: 'A3', width: 842 },
  { height: 842, isMetric: true, name: 'A4', width: 595 },
  { height: 595, isMetric: true, name: 'A5', width: 420 },
  { height: 792, isMetric: false, name: 'Letter', width: 612 },
  { height: 1008, isMetric: false, name: 'Legal', width: 612 },
];

export function formatPageSize({
  height,
  width,
}: {
  height: number;
  width: number;
}): string {
  const format = FORMATS.find(
    (item) =>
      Math.abs(item.width - Math.min(height, width)) < TOLERANCE &&
      Math.abs(item.height - Math.max(height, width)) < TOLERANCE,
  );

  if (format && !format.isMetric) {
    const toInches = (size: number) =>
      Math.round((size / POINTS_PER_INCH) * 10) / 10;

    return `${format.name}, ${toInches(width)} × ${toInches(height)} in`;
  }
  const size = [width, height]
    .map((side) => Math.round(side * MILLIMETRES_PER_POINT))
    .join(' × ');

  return `${format ? `${format.name}, ` : ''}${size} mm`;
}
