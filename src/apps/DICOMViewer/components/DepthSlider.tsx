import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { DEPTHS } from '../constants';
import { type Viewport } from '../models/Viewport';
import classes from './DepthSlider.module.css';

export type DepthSliderProps = {
  className?: string;
  /** To be observed by the parent. */
  viewport: Viewport;
};

/** For the views that depend on a depth. */
export const DepthSlider: FunctionComponent<DepthSliderProps> = ({
  className,
  viewport,
}) => {
  const options = DEPTHS[viewport.viewType];

  if (options === undefined) {
    return null;
  }
  const { end, label, start } = options;

  return (
    <label className={cn(classes.depthSlider, className)}>
      {start}
      <input
        aria-label={label}
        max={1}
        min={0}
        onInput={(event) => {
          // oxlint-disable-next-line react-hooks/immutability
          viewport.depth = event.currentTarget.valueAsNumber;
        }}
        step={0.01}
        type="range"
        value={viewport.depth}
      />
      {end}
    </label>
  );
};
