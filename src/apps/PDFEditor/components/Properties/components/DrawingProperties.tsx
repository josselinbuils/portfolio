import { type FunctionComponent } from 'preact';

import { type Annotation } from '../../../types/Annotation';
import buttonClasses from '../../button.module.css';
import { ColorField } from '../../ColorField/ColorField';
import classes from '../Properties.module.css';
import { NumberField } from './NumberField';

export type DrawingPropertiesProps = DrawingLook & {
  isFillable: boolean;
  onChange: (changes: Partial<DrawingLook>) => void;
};

type DrawingLook = Pick<Annotation, 'fillColor' | 'lineWidth'>;

export const DrawingProperties: FunctionComponent<DrawingPropertiesProps> = ({
  fillColor,
  isFillable,
  lineWidth,
  onChange,
}) => (
  <>
    <NumberField
      className={classes.number}
      label="Line width"
      max={50}
      min={0.2}
      onChange={(newWidth) => onChange({ lineWidth: newWidth })}
      value={lineWidth}
    />
    {isFillable && (
      <div className={classes.field}>
        <span>Fill</span>
        <ColorField
          colors={[]}
          label="Fill"
          onChange={(newColor) => onChange({ fillColor: newColor })}
          value={fillColor}
        />
        <button
          aria-pressed={!fillColor}
          className={buttonClasses.button}
          onClick={() => onChange({ fillColor: undefined })}
          type="button"
        >
          None
        </button>
      </div>
    )}
  </>
);
