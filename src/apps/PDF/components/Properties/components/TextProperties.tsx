import { faBold } from '@fortawesome/free-solid-svg-icons/faBold';
import { faItalic } from '@fortawesome/free-solid-svg-icons/faItalic';
import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { type TextFont, type TextStyle } from '../../../types/Text';
import { ColorField } from '../../ColorField/ColorField';
import { ToolButton } from '../../ToolButton';
import { COLORS } from '../colors';
import classes from '../Properties.module.css';
import { NumberField } from './NumberField';

export type TextPropertiesProps = {
  /** The font of the file can be kept. */
  hasOriginalFont: boolean;
  /** Only for a paragraph. */
  isWrapped?: boolean;
  onChange: (style: Partial<TextStyle>) => void;
  onWrap?: (isWrapped: boolean) => void;
  style: TextStyle;
};

const FONTS: { label: string; value: TextFont }[] = [
  { label: 'Font of the file', value: 'original' },
  { label: 'Sans serif', value: 'sans' },
  { label: 'Serif', value: 'serif' },
  { label: 'Monospace', value: 'mono' },
];

export const TextProperties: FunctionComponent<TextPropertiesProps> = ({
  hasOriginalFont,
  isWrapped,
  onChange,
  onWrap,
  style: { color, font, isBold, isItalic, size },
}) => (
  <>
    <Select
      className={classes.font}
      label="Font"
      onChange={(newFont) => onChange({ font: newFont as TextFont })}
      options={FONTS.slice(hasOriginalFont ? 0 : 1)}
      value={font}
    />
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
    {isWrapped !== undefined && (
      <label className={classes.field} data-keeps-focus>
        <input
          checked={isWrapped}
          onChange={() => onWrap?.(!isWrapped)}
          type="checkbox"
        />
        Wrap the paragraph
      </label>
    )}
  </>
);
