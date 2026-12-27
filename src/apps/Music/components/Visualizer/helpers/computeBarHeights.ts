export const BAR_COUNT = 44;
const MIN_HEIGHT = 8;
const MAX_HEIGHT = 100;

/**
 * Heights in % of the last peaks played. Between two peaks, each bar goes to the
 * height of the next one.
 *
 * @param progress 0 -> 1
 */
export function computeBarHeights(peaks: number[], progress: number): number[] {
  const maxPeak = Math.max(...peaks, 1);
  const position = progress * (peaks.length - 1);
  const playedPeaks = Math.floor(position);
  const share = position - playedPeaks;

  return Array.from({ length: BAR_COUNT }, (_, i) => {
    const index = playedPeaks - BAR_COUNT + i;
    const peak = peaks[index] ?? 0;
    const nextPeak = peaks[index + 1] ?? 0;
    const barPeak = peak + (nextPeak - peak) * share;

    return MIN_HEIGHT + (barPeak / maxPeak) * (MAX_HEIGHT - MIN_HEIGHT);
  });
}
