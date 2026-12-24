import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { type Design } from '../interfaces/Design';

const BAR_COUNT = 44;
const MIN_HEIGHT = 8;
const MAX_HEIGHT = 100;

export type VisualizerProps = Pick<Design, 'classes'> & {
  peaks?: number[];
  progress: number;
};

function computeBarHeights(peaks: number[], progress: number): number[] {
  const maxPeak = Math.max(...peaks, 1);
  const currentPeakIndex = Math.ceil((progress / 100) * (peaks.length - 1));

  return Array.from({ length: BAR_COUNT }, (_, i) => {
    const barPeak = peaks[currentPeakIndex - BAR_COUNT + i] ?? 0;
    return MIN_HEIGHT + (barPeak / maxPeak) * (MAX_HEIGHT - MIN_HEIGHT);
  });
}

export const Visualizer: FunctionComponent<VisualizerProps> = ({
  classes,
  peaks,
  progress,
}) => {
  const barHeights = useMemo(
    () => computeBarHeights(peaks ?? [], progress),
    [peaks, progress],
  );

  return (
    <div aria-hidden className={classes.visualizer}>
      {barHeights.map((height, index) => (
        // The bars never move
        // oxlint-disable-next-line react/no-array-index-key
        <i key={index} style={{ height: `${height.toFixed(1)}%` }} />
      ))}
    </div>
  );
};
