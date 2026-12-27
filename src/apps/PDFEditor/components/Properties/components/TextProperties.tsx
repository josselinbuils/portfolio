import { faBold } from '@fortawesome/free-solid-svg-icons/faBold';
import { faItalic } from '@fortawesome/free-solid-svg-icons/faItalic';
import { type FunctionComponent } from 'preact';

import { type TextFont, type TextStyle } from '../../../types/Text';
import { ColorField } from '../../ColorField/ColorField';
import fieldClasses from '../../field.module.css';
import { ToolButton } from '../../ToolButton';
import { COLORS } from '../colors';
import classes from '../Properties.module.css';
import { NumberField } from './NumberField';

export type TextPropertiesProps = {
  /** The font of the file can be kept. */
  hasOriginalFont: boolean;
  onChange: (style: Partial<TextStyle>) => void;
  style: TextStyle;
};

const FONTS: { font: TextFont; label: string }[] = [
  { font: 'original', label: 'Font of the file' },
  { font: 'sans', label: 'Sans serif' },
  { font: 'serif', label: 'Serif' },
  { font: 'mono', label: 'Monospace' },
];

export const TextProperties: FunctionComponent<TextPropertiesProps> = ({
  hasOriginalFont,
  onChange,
  style: { color, font, isBold, isItalic, size },
}) => (
  <>
    <select
      aria-label="Font"
      className={fieldClasses.field}
      onChange={({ currentTarget }) =>
        onChange({ font: currentTarget.value as TextFont })
      }
      style={{ flex: '0 1 auto' }}
      value={font}
    >
      {FONTS.slice(hasOriginalFont ? 0 : 1).map((item) => (
        <option key={item.font} value={item.font}>
          {item.label}
        </option>
      ))}
    </select>
    <div className={classes.row}>
      <NumberField
        className={classes.number}
        label="Size"
        max={1000}
        min={1}
        onChange={(newSize) => onChange({ size: newSize })}
        value={size}
      />
      <ToolButton
        icon={faBold}
        isPressed={isBold}
        label="Bold"
        onClick={() => onChange({ isBold: !isBold })}
      />
      <ToolButton
        icon={faItalic}
        isPressed={isItalic}
        label="Italic"
        onClick={() => onChange({ isItalic: !isItalic })}
      />
    </div>
    <ColorField
      colors={COLORS}
      label="Color"
      onChange={(newColor) => onChange({ color: newColor })}
      value={color}
    />
  </>
);
