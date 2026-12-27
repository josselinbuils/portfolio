import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import classes from './ColorField.module.css';

export type ColorFieldProps = {
  colors: string[];
  label: string;
  onChange: (color: string) => void;
  value: string | undefined;
};

/** While another color is being looked for. */
const QUIET_MS = 250;

/** A few usual colors, and any other one. */
export const ColorField: FunctionComponent<ColorFieldProps> = ({
  colors,
  label,
  onChange,
  value,
}) => {
  const [draft, setDraft] = useState<string>();
  const timeoutRef = useRef<number>(undefined);

  useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

  return (
    <div aria-label={label} className={classes.colorField} role="group">
      {colors.map((color) => (
        <button
          aria-label={color}
          aria-pressed={value === color}
          className={classes.color}
          key={color}
          onClick={() => onChange(color)}
          style={{ background: color }}
          title={color}
          type="button"
        />
      ))}
      <input
        aria-label={`${label}: other color`}
        className={classes.color}
        onInput={({ currentTarget }) => {
          const color = currentTarget.value;

          setDraft(color);
          window.clearTimeout(timeoutRef.current);
          timeoutRef.current = window.setTimeout(() => {
            setDraft(undefined);
            onChange(color);
          }, QUIET_MS);
        }}
        title="Other color"
        type="color"
        value={draft ?? value ?? '#ffffff'}
      />
    </div>
  );
};
