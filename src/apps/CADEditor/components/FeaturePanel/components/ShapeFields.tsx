import { type FunctionComponent } from 'preact';

import { updateShape } from '../../../store/actions';
import { type Point2, type SketchShape } from '../../../types/Feature';
import { MIN_LENGTH } from '../constants';
import classes from '../FeaturePanel.module.css';
import { NumberField } from './NumberField';

export type ShapeFieldsProps = {
  index: number;
  /** Lets the user type the first dimension straight away. */
  isFocused: boolean;
  shape: SketchShape;
};

/** Dimensions of a shape. */
export const ShapeFields: FunctionComponent<ShapeFieldsProps> = ({
  index,
  isFocused,
  shape,
}) => {
  const renderField = <Shape extends SketchShape>(
    item: Shape,
    key: keyof Shape,
    label: string,
    hasFocus = false,
  ) => (
    <NumberField
      isFocused={hasFocus}
      label={label}
      min={['x', 'y'].includes(String(key)) ? undefined : MIN_LENGTH}
      onChange={(value) => updateShape(index, { ...item, [key]: value })}
      value={item[key] as number}
    />
  );

  return (
    <>
      {shape.type === 'rectangle' && (
        <>
          {renderField(shape, 'width', 'Width', isFocused)}
          {renderField(shape, 'height', 'Height')}
        </>
      )}
      {shape.type === 'circle' &&
        renderField(shape, 'diameter', 'Diameter', isFocused)}
      {'points' in shape ? (
        shape.points.map((point, pointIndex) => (
          // oxlint-disable-next-line react/no-array-index-key -- the points have no identity
          <div className={classes.point} key={pointIndex}>
            {(['X', 'Y'] as const).map((label, axis) => (
              <NumberField
                key={label}
                label={`${label}${pointIndex + 1}`}
                onChange={(value) =>
                  updateShape(index, {
                    ...shape,
                    points: shape.points.with(
                      pointIndex,
                      point.with(axis, value) as Point2,
                    ),
                  })
                }
                unit=""
                value={point[axis]}
              />
            ))}
          </div>
        ))
      ) : (
        <>
          {renderField(shape, 'x', 'Center X')}
          {renderField(shape, 'y', 'Center Y')}
        </>
      )}
    </>
  );
};
