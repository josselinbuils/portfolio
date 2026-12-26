import { type FunctionComponent } from 'preact';

import { useCADStore } from '../../../store/useCADStore';
import {
  type CornerRef,
  type FaceRef,
  type SeatRef,
} from '../../../types/Feature';
import { getBodyName } from '../../../utils/features';
import fieldClasses from '../../Field.module.css';
import classes from '../FeaturePanel.module.css';

export type PickFieldProps = {
  label: string;
  /** Waits for another click in the 3D view. */
  onReset: () => void;
  picked: CornerRef | FaceRef | SeatRef | undefined;
};

/** What is picked on a body, or has to be. */
export const PickField: FunctionComponent<PickFieldProps> = ({
  label,
  onReset,
  picked,
}) => {
  const { history } = useCADStore();
  const kind = picked && 'kind' in picked ? picked.kind : 'face';

  return (
    <div className={fieldClasses.field}>
      {label}
      {picked ? (
        <button
          aria-label={`${label}: pick another one`}
          className={classes.pick}
          onClick={onReset}
          title="Pick another one"
          type="button"
        >
          {`${{ corner: 'Corner', edge: 'Edge', face: 'Face' }[kind]} of ${getBodyName(history.present, picked.bodyId)}`}
        </button>
      ) : (
        <span>Click it</span>
      )}
    </div>
  );
};
