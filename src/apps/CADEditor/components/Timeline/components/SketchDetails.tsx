import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  confirmDraft,
  deleteSelected,
  updateDraft,
} from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type FeatureOf } from '../../../types/Feature';
import { analyseSketch } from '../../../utils/sketchSolver';
import { NumberField } from '../../NumberField';
import classes from '../Timeline.module.css';

export type SketchDetailsProps = { sketch: FeatureOf<'sketch'> };

/** Whether the sketch being edited can still move, and where it is. */
export const SketchDetails: FunctionComponent<SketchDetailsProps> = ({
  sketch,
}) => {
  const { constraints = [], offset, shapes } = sketch;
  const hasSelection = useCADStore(
    ({ selectedConstraintIndex, selectedEntities }) =>
      selectedConstraintIndex !== undefined ||
      selectedEntities.some(({ shape }) => shape >= 0),
  );
  const freedom = useMemo(
    () => analyseSketch(shapes, constraints).freedom,
    [constraints, shapes],
  );

  return (
    <form
      className={classes.sketch}
      onSubmit={(event) => {
        event.preventDefault();
        confirmDraft();
      }}
    >
      <span className={classes.note}>
        {shapes.length === 0
          ? 'A shape inside another one makes a hole'
          : freedom === 0
            ? 'Fully defined'
            : `${freedom} degree${freedom > 1 ? 's' : ''} of freedom left`}
      </span>
      <NumberField
        label="Plane offset"
        onChange={(value) => updateDraft({ ...sketch, offset: value })}
        value={offset}
      />
      <button
        disabled={!hasSelection}
        onClick={deleteSelected}
        title="Delete the selection (Del)"
        type="button"
      >
        <FontAwesomeIcon icon={faTrashCan} />
      </button>
    </form>
  );
};
