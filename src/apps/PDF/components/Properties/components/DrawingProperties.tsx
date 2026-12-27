import { type FunctionComponent } from 'preact';

import { type Annotation } from '../../../types/Annotation';
import { type StepId } from '../../../types/Document';
import { ColorField } from '../../ColorField/ColorField';
import { ToolButton } from '../../ToolButton';
import { COLORS, FILL_COLORS } from '../colors';
import classes from '../Properties.module.css';
import { NumberField } from './NumberField';
import { OpacityField } from './OpacityField';
import { Section } from './Section';

export type DrawingPropertiesProps = {
  isFillable: boolean;
  look: DrawingLook;
  onChange: (changes: Partial<DrawingLook>, stepId?: StepId) => void;
};

type DrawingLook = Pick<
  Annotation,
  'color' | 'fillColor' | 'lineWidth' | 'opacity'
>;

const LINES = [
  { label: 'Thin', lineWidth: 1 },
  { label: 'Medium', lineWidth: 3 },
  { label: 'Thick', lineWidth: 6 },
];

export const DrawingProperties: FunctionComponent<DrawingPropertiesProps> = ({
  isFillable,
  look: { color, fillColor, lineWidth: currentWidth, opacity },
  onChange,
}) => (
  <>
    <Section label="Line">
      {LINES.map(({ label, lineWidth }) => (
        <ToolButton
          className={classes.button}
          isPressed={currentWidth === lineWidth}
          key={label}
          label={label}
          onClick={() => onChange({ lineWidth })}
        >
          <span
            className={classes.line}
            style={{ height: `${lineWidth / 10}rem` }}
          />
        </ToolButton>
      ))}
      <NumberField
        className={classes.number}
        max={50}
        min={0.2}
        name="Line width, in points"
        onChange={(lineWidth) => onChange({ lineWidth })}
        value={currentWidth}
      />
    </Section>
    <Section label="Color">
      <ColorField
        colors={COLORS}
        label="Color"
        onChange={(newColor) => onChange({ color: newColor })}
        value={color}
      />
    </Section>
    {isFillable && (
      <Section label="Fill">
        <ColorField
          colors={FILL_COLORS}
          label="Fill"
          onChange={(newColor) => onChange({ fillColor: newColor })}
          onClear={() => onChange({ fillColor: undefined })}
          value={fillColor}
        />
      </Section>
    )}
    <OpacityField
      onChange={(newOpacity, stepId) =>
        onChange({ opacity: newOpacity }, stepId)
      }
      value={opacity}
    />
  </>
);
