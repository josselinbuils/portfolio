import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { type FunctionComponent } from 'preact';

import { hidePopover } from '../helpers/hidePopover';
import { PALETTE } from '../helpers/palette';
import classes from '../Toolbar.module.css';
import { PopoverButton } from './PopoverButton';

export type ColorButtonProps = {
  color: string | undefined;
  icon: IconDefinition;
  label: string;
  /** Name of the choice that has no color. */
  noneLabel: string;
  onChange: (color: string | undefined) => void;
};

export const ColorButton: FunctionComponent<ColorButtonProps> = ({
  color,
  icon,
  label,
  noneLabel,
  onChange,
}) => {
  function choose(element: Element, newColor: string | undefined) {
    hidePopover(element);
    onChange(newColor);
  }

  return (
    <PopoverButton
      icon={icon}
      label={label}
      mark={
        <span
          className={classes.colorMark}
          style={{ background: color ?? 'transparent' }}
        />
      }
    >
      <button
        className={classes.textButton}
        onClick={({ currentTarget }) => choose(currentTarget, undefined)}
        type="button"
      >
        {noneLabel}
      </button>
      <div className={classes.palette}>
        {PALETTE.flat().map((paletteColor) => (
          <button
            aria-label={paletteColor}
            aria-pressed={paletteColor === color}
            key={paletteColor}
            onClick={({ currentTarget }) => choose(currentTarget, paletteColor)}
            style={{ background: paletteColor }}
            type="button"
          />
        ))}
      </div>
      <label className={classes.customColor}>
        Other
        <input
          onChange={({ currentTarget }) =>
            choose(currentTarget, currentTarget.value)
          }
          type="color"
          value={color ?? '#000000'}
        />
      </label>
    </PopoverButton>
  );
};
