import { type FunctionComponent } from 'preact';

import { DEPTHS } from '../constants';
import { type Viewport } from '../models/Viewport';
import { Slider } from './Slider';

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
    <Slider
      className={className}
      end={end}
      label={label}
      max={1}
      onChange={(value) => {
        // oxlint-disable-next-line react-hooks/immutability
        viewport.depth = value;
      }}
      start={start}
      step={0.01}
      value={viewport.depth}
    />
  );
};
