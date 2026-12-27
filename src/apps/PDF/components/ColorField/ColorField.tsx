import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { Icon } from '../Icon';
import classes from './ColorField.module.css';

export type ColorFieldProps = {
  /** With a button to choose any color. */
  acceptsOthers?: boolean;
  colors: string[];
  label: string;
  onChange: (color: string) => void;
  /** With a button for no color at all. */
  onClear?: () => void;
  value: string | undefined;
};

const NAMES: Record<string, string | undefined> = {
  '#000000': 'Black',
  '#1a66cc': 'Blue',
  '#1d3fa8': 'Blue',
  '#2c8a4b': 'Green',
  '#7a4bc2': 'Purple',
  '#14213d': 'Dark blue',
  '#a6d3ff': 'Light blue',
  '#a8e6a1': 'Light green',
  '#c8372d': 'Red',
  '#d5c2ff': 'Light purple',
  '#d97a06': 'Orange',
  '#ffb8d2': 'Pink',
  '#ffe066': 'Yellow',
  '#ffffff': 'White',
};
/** While another color is being looked for. */
const QUIET_MS = 250;

/** A few usual colors, and any other one. */
export const ColorField: FunctionComponent<ColorFieldProps> = ({
  acceptsOthers = true,
  colors,
  label,
  onChange,
  onClear,
  value,
}) => {
  const [draft, setDraft] = useState<string>();
  const timeoutRef = useRef<number>(undefined);
  const shownValue = draft ?? value;
  const isOther = shownValue !== undefined && !colors.includes(shownValue);

  useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

  return (
    <div aria-label={label} className={classes.colorField} role="group">
      {onClear && (
        <button
          aria-label="None"
          aria-pressed={value === undefined}
          className={cn(classes.color, classes.none)}
          onClick={onClear}
          title="None"
          type="button"
        />
      )}
      {colors.map((color) => {
        const name = NAMES[color] ?? color;

        return (
          <button
            aria-label={name}
            aria-pressed={value === color}
            className={classes.color}
            key={color}
            onClick={() => onChange(color)}
            style={{ background: color }}
            title={name}
            type="button"
          />
        );
      })}
      {acceptsOthers && (
        <span
          className={classes.color}
          data-used={isOther}
          style={isOther ? { background: shownValue } : undefined}
        >
          {!isOther && <Icon name="plus" size={16} />}
          <input
            aria-label={`${label}: other color`}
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
            value={shownValue ?? '#ffffff'}
          />
        </span>
      )}
    </div>
  );
};
