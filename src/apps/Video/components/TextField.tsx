import { type FunctionComponent } from 'preact';

import { endEdit } from '../store/filmActions';
import { useVideoApp } from '../store/VideoApp';
import classes from './fields.module.css';

export type TextFieldProps = {
  label: string;
  maxLength: number;
  onChange: (value: string) => void;
  value: string;
};

export const TextField: FunctionComponent<TextFieldProps> = ({
  label,
  onChange,
  ...inputProps
}) => {
  const app = useVideoApp();

  return (
    <input
      aria-label={label}
      className={classes.textField}
      onBlur={() => endEdit(app)}
      onInput={({ currentTarget }) => onChange(currentTarget.value)}
      onKeyDown={({ currentTarget, key }) => {
        if (key === 'Enter' || key === 'Escape') {
          currentTarget.blur();
        }
      }}
      type="text"
      {...inputProps}
    />
  );
};
