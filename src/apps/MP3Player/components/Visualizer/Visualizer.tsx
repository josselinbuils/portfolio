import { type FunctionComponent } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

import { type Design } from '../../interfaces/Design';
import { BAR_COUNT, computeBarHeights } from './helpers/computeBarHeights';

export type VisualizerProps = Pick<Design, 'classes'> & {
  /** 0 -> 1, more precise than the progress. */
  getProgress: () => number;
  paused: boolean;
  peaks?: number[];
  progress: number;
};

export const Visualizer: FunctionComponent<VisualizerProps> = ({
  classes,
  getProgress,
  paused,
  peaks = [],
  progress,
}) => {
  const barsRef = useRef<HTMLDivElement>(null);

  // The progress only changes a few times per second
  useLayoutEffect(() => {
    const isStill =
      paused || matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;

    function draw() {
      computeBarHeights(peaks, getProgress()).forEach((height, index) => {
        const bar = barsRef.current?.children[index] as HTMLElement;
        bar.style.height = `${height.toFixed(1)}%`;
      });
      if (!isStill) {
        frame = requestAnimationFrame(draw);
      }
    }

    draw();

    return () => cancelAnimationFrame(frame);
  }, [getProgress, paused, peaks, progress]);

  return (
    <div aria-hidden className={classes.visualizer} ref={barsRef}>
      {Array.from({ length: BAR_COUNT }, (_, index) => (
        <i key={index} />
      ))}
    </div>
  );
};
