import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import classes from './Slider.module.css';

export type SliderProps = {
  className?: string;
  end: string;
  label: string;
  max: number;
  onChange: (value: number) => void;
  start: string;
  step?: number;
  value: number;
};

export const Slider: FunctionComponent<SliderProps> = ({
  className,
  end,
  label,
  max,
  onChange,
  start,
  step,
  value,
}) => (
  <label className={cn(classes.slider, className)}>
    {start}
    <input
      aria-label={label}
      max={max}
      min={0}
      onInput={(event) => onChange(event.currentTarget.valueAsNumber)}
      step={step}
      type="range"
      value={value}
    />
    {end}
  </label>
);
