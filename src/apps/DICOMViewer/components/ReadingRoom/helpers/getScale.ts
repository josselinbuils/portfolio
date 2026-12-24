const MAX_LENGTH_PX = 110;

/** Longest round length that fits in the scale bar. */
export function getScale(mmPerPixel: number): {
  label: string;
  lengthPx: number;
} {
  const maxLength = MAX_LENGTH_PX * mmPerPixel;
  const magnitude = 10 ** Math.floor(Math.log10(maxLength));
  const factor = [5, 2, 1].find((value) => value * magnitude <= maxLength)!;
  const length = factor * magnitude;

  return {
    label: length >= 10 ? `${length / 10} cm` : `${length} mm`,
    lengthPx: length / mmPerPixel,
  };
}
