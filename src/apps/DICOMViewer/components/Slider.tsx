import { type FunctionComponent } from 'preact';

import classes from './Slider.module.css';

export type SliderProps = {
  end: string;
  label: string;
  max: number;
  onChange: (value: number) => void;
  start: string;
  step?: number;
  value: number;
};

export const Slider: FunctionComponent<SliderProps> = ({
  end,
  label,
  max,
  onChange,
  start,
  step,
  value,
}) => (
  <label className={classes.slider}>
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
