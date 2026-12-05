import { type Ref } from 'preact';

import classes from './ProgressBar.module.css';

export type ProgressBarProps = {
  onSeekStart: (downEvent: PointerEvent) => void;
  progress: number;
  ref?: Ref<HTMLDivElement>;
};

export const ProgressBar = ({
  onSeekStart,
  progress,
  ref,
}: ProgressBarProps) => (
  // The progress bar is also the seek control.
  // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
  <div
    className={classes.progressBar}
    onPointerDown={onSeekStart}
    ref={ref}
    role="progressbar"
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    tabIndex={0}
  >
    <div className={classes.barContainer}>
      <div className={classes.bar} style={{ width: `${progress}%` }} />
    </div>
  </div>
);
