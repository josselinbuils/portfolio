import { type FunctionComponent } from 'preact';

import { endEdit } from '../store/filmActions';
import { useVideoApp } from '../store/VideoApp';
import classes from './fields.module.css';

export type SliderProps = {
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  step: number;
  /** The value, as it is read. */
  text: string;
  value: number;
};

export const Slider: FunctionComponent<SliderProps> = ({
  label,
  onChange,
  text,
  value,
  ...inputProps
}) => {
  const app = useVideoApp();
  const end = () => endEdit(app);

  return (
    <label className={classes.slider}>
      <span>{label}</span>
      <input
        aria-valuetext={text}
        onInput={({ currentTarget }) => onChange(Number(currentTarget.value))}
        onKeyUp={end}
        onPointerUp={end}
        type="range"
        value={value}
        {...inputProps}
      />
      <output>{text}</output>
    </label>
  );
};
