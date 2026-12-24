import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { deleteShape, updateSketchShapes } from '../../../store/actions';
import { type Point2, type SketchShape } from '../../../types/Feature';
import { MIN_LENGTH } from '../constants';
import classes from '../FeaturePanel.module.css';
import { NumberField } from './NumberField';

export type SketchFieldsProps = {
  selectedIndex: number | undefined;
  shapes: SketchShape[];
};

/** Dimensions of the selected shape. */
export const SketchFields: FunctionComponent<SketchFieldsProps> = ({
  selectedIndex = -1,
  shapes,
}) => {
  const shape = shapes.at(selectedIndex);

  if (selectedIndex < 0 || !shape) {
    return (
      <p className={classes.note}>
        {shapes.length === 0
          ? 'Draw a closed shape. A shape inside another one makes a hole.'
          : 'Select a shape to change its dimensions.'}
      </p>
    );
  }

  const renderField = <Shape extends SketchShape>(
    item: Shape,
    key: keyof Shape,
    label: string,
    isFocused = false,
  ) => (
    <NumberField
      isFocused={isFocused}
      label={label}
      min={['x', 'y'].includes(String(key)) ? undefined : MIN_LENGTH}
      onChange={(value) => updateShape({ ...item, [key]: value })}
      value={item[key] as number}
    />
  );

  function updateShape(newShape: SketchShape): void {
    updateSketchShapes(shapes.with(selectedIndex, newShape), selectedIndex);
  }

  return (
    <>
      <h3 className={classes.subtitle}>
        {shape.type}
        <button
          onClick={deleteShape}
          title="Delete the shape (Del)"
          type="button"
        >
          <FontAwesomeIcon icon={faTrashCan} />
        </button>
      </h3>
      {shape.type === 'rectangle' && (
        <>
          {renderField(shape, 'width', 'Width', true)}
          {renderField(shape, 'height', 'Height')}
        </>
      )}
      {shape.type === 'circle' &&
        renderField(shape, 'diameter', 'Diameter', true)}
      {shape.type === 'polyline' ? (
        shape.points.map((point, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- the points have no identity
          <div className={classes.point} key={index}>
            {(['X', 'Y'] as const).map((label, axis) => (
              <NumberField
                key={label}
                label={`${label}${index + 1}`}
                onChange={(value) =>
                  updateShape({
                    ...shape,
                    points: shape.points.with(
                      index,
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
