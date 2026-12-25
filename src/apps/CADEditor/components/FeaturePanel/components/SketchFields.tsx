import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { deleteSelected } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type FeatureOf } from '../../../types/Feature';
import { CONSTRAINT_RULES } from '../../../utils/sketchConstraints';
import { analyseSketch } from '../../../utils/sketchSolver';
import classes from '../FeaturePanel.module.css';
import { ShapeFields } from './ShapeFields';

export type SketchFieldsProps = { sketch: FeatureOf<'sketch'> };

/** What is selected in the sketch, and whether the sketch can still move. */
export const SketchFields: FunctionComponent<SketchFieldsProps> = ({
  sketch: { constraints = [], shapes },
}) => {
  const { selectedConstraintIndex, selectedEntities, sketchTool } =
    useCADStore();
  const freedom = useMemo(
    () => analyseSketch(shapes, constraints).freedom,
    [constraints, shapes],
  );
  const constraint = constraints.at(
    selectedConstraintIndex ?? constraints.length,
  );
  const entity =
    sketchTool === 'size'
      ? undefined
      : selectedEntities.findLast(({ shape }) => shape >= 0);
  const selectedShape = entity && shapes[entity.shape];

  if (shapes.length === 0) {
    return (
      <p className={classes.note}>
        Draw a closed shape. A shape inside another one makes a hole.
      </p>
    );
  }

  return (
    <>
      <p className={classes.note}>
        {freedom === 0
          ? 'Fully defined.'
          : `${freedom} degree${freedom > 1 ? 's' : ''} of freedom left.`}
      </p>
      {(constraint ?? selectedShape) ? (
        <h3 className={classes.subtitle}>
          {constraint
            ? constraint.type === 'size'
              ? 'Dimension'
              : CONSTRAINT_RULES[constraint.type].label
            : selectedShape?.type}
          <button onClick={deleteSelected} title="Delete (Del)" type="button">
            <FontAwesomeIcon icon={faTrashCan} />
          </button>
        </h3>
      ) : (
        <p className={classes.note}>Select a shape to change its dimensions.</p>
      )}
      {selectedShape && (
        <ShapeFields
          index={entity.shape}
          isFocused={entity.kind === 'shape'}
          key={`${entity.shape}-${entity.kind}`}
          shape={selectedShape}
        />
      )}
    </>
  );
};
