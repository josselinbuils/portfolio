import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import classes from '../Specimen.module.css';

export type SliderProps = {
  className?: string;
  end: string;
  label: string;
  max: number;
  onChange: (value: number) => void;
  start: string;
  value: number;
};

export const Slider: FunctionComponent<SliderProps> = ({
  className,
  end,
  label,
  max,
  onChange,
  start,
  value,
}) => (
  <label
    className={cn(classes.slider, className)}
    style={{ '--position': value / max }}
  >
    <span>{start}</span>
    <span>{end}</span>
    <input
      aria-label={label}
      max={max}
      min={0}
      onInput={(event) => onChange(event.currentTarget.valueAsNumber)}
      type="range"
      value={value}
    />
  </label>
);
