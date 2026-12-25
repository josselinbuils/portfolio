import { type FunctionComponent } from 'preact';
import { type CSSProperties } from 'preact/compat';
import { useEffect, useRef } from 'preact/hooks';

import { escape, setSizeValue } from '../../../store/actions';
import { type SketchSize } from '../../../types/Feature';
import { isAngle } from '../../../utils/sketchSizes';
import { formatNumber } from '../helpers/sketchShapes';
import classes from './SketchOverlay.module.css';

export type SizeFieldProps = { size: SketchSize; style: CSSProperties };

/** Takes the place of the text of a size to type its value. */
export const SizeField: FunctionComponent<SizeFieldProps> = ({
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
        min={0.01}
        onBlur={({ currentTarget }) => {
          if (currentTarget.validity.valid) {
            setSizeValue(Number(currentTarget.value));
          } else {
            escape();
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
