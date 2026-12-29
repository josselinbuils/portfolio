import { type FunctionComponent } from 'preact';
import { type CSSProperties } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';

import { escape, previewSizeValue, setSizeValue } from '../../../store/actions';
import { type SketchSize } from '../../../types/Feature';
import { isAngle } from '../../../utils/sketchSizes';
import { formatNumber } from '../helpers/sketchShapes';
import classes from './SketchOverlay.module.css';

export type SizeFieldProps = {
  min?: number;
  onChange?: (value: number) => void;
  size: SketchSize;
  style: CSSProperties;
};

/** Takes the place of the text of a size to type its value. */
export const SizeField: FunctionComponent<SizeFieldProps> = ({
  min,
  onChange = setSizeValue,
  size,
  style,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.select(), []);

  return (
    <form
      className={classes.sizeField}
      onSubmit={(event) => {
        event.preventDefault();
        inputRef.current?.blur();
      }}
      style={style}
    >
      <input
        aria-label="Size"
        defaultValue={formatNumber(size.value)}
        max={isAngle(size) ? 179.9 : undefined}
        min={min}
        onBlur={({ currentTarget }) => {
          if (currentTarget.validity.valid) {
            onChange(Number(currentTarget.value));
          } else {
            escape();
          }
        }}
        onInput={({ currentTarget }) => {
          if (currentTarget.validity.valid) {
            previewSizeValue(Number(currentTarget.value));
          }
        }}
        ref={inputRef}
        required
        step="any"
        type="number"
      />
      {isAngle(size) ? '°' : 'mm'}
    </form>
  );
};
