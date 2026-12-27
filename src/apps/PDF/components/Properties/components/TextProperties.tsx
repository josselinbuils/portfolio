import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { type TextFont, type TextStyle } from '../../../types/Text';
import { ColorField } from '../../ColorField/ColorField';
import { ToolButton } from '../../ToolButton';
import { COLORS } from '../colors';
import classes from '../Properties.module.css';
import { NumberField } from './NumberField';
import { Section } from './Section';

export type TextPropertiesProps = {
  /** The one of the file. */
  fontName?: string;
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
  fontName,
  hasOriginalFont,
  isWrapped,
  onChange,
  onWrap,
  style: { color, font, isBold, isItalic, size },
}) => (
  <>
    <Section label="Font">
      <Select
        className={classes.font}
        label="Font"
        onChange={(newFont) => onChange({ font: newFont as TextFont })}
        options={FONTS.slice(hasOriginalFont ? 0 : 1).map((item) =>
          item.value === 'original' && font === 'original' && fontName
            ? { ...item, label: fontName }
            : item,
        )}
        value={font}
      />
      <NumberField
        className={classes.number}
        max={1000}
        min={1}
        name="Size, in points"
        onChange={(newSize) => onChange({ size: newSize })}
        value={size}
      />
    </Section>
    <Section label="Style">
      <ToolButton
        className={classes.button}
        isPressed={isBold}
        label="Bold"
        onClick={() => onChange({ isBold: !isBold })}
      >
        <b>B</b>
      </ToolButton>
      <ToolButton
        className={classes.button}
        isPressed={isItalic}
        label="Italic"
        onClick={() => onChange({ isItalic: !isItalic })}
      >
        <i>I</i>
      </ToolButton>
    </Section>
    <Section label="Color">
      <ColorField
        colors={COLORS}
        label="Color"
        onChange={(newColor) => onChange({ color: newColor })}
        value={color}
      />
    </Section>
    {isWrapped !== undefined && (
      <label className={classes.checkbox} data-keeps-focus>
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
