export type HeightPoint = { value: number; x: number; y: number };

/** Cuts a flat shape along the lines where its height is one of the limits, given from the lowest one. */
export function splitByBands(
  points: readonly HeightPoint[],
  limits: readonly number[],
): { band: number; points: HeightPoint[] }[] {
  const values = points.map(({ value }) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const lastBand = limits.length - 2;

  return limits.slice(1).flatMap((end, band) => {
    const start = limits[band];

    // A flat shape on a limit only belongs to the band over it
    if (
      (high <= start && !(low === start || band === 0)) ||
      (low >= end && band < lastBand)
    ) {
      return [];
    }
    const piece = cut(cut(points, start, 1), end, -1);

    return piece.length > 0 ? [{ band, points: piece }] : [];
  });
}

/** Keeps the part over a value, or under it if the sense is -1. */
function cut(
  points: readonly HeightPoint[],
  limit: number,
  sense: -1 | 1,
): HeightPoint[] {
  const isKept = ({ value }: HeightPoint): boolean =>
    (value - limit) * sense >= 0;

  return points.flatMap((point, index) => {
    const next = points[(index + 1) % points.length];
    const kept = isKept(point) ? [point] : [];

    if (isKept(point) === isKept(next)) {
      return kept;
    }
    const share = (limit - point.value) / (next.value - point.value);

    return [
      ...kept,
      {
        value: limit,
        x: point.x + (next.x - point.x) * share,
        y: point.y + (next.y - point.y) * share,
      },
    ];
  });
}
