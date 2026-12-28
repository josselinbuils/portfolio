import { type FunctionComponent } from 'preact';

import { useCADStore } from '../../../store/useCADStore';
import { useProgressStore } from '../../../store/useProgressStore';
import { getProgressCount } from '../../../utils/getProgressCount';
import classes from '../Timeline.module.css';

/** While what is shown changes. */
export const BusyStatus: FunctionComponent = () => {
  const isCleaningUp = useCADStore((state) => state.isCleaningUp);
  const progress = useProgressStore((state) => state.progress);

  return (
    <span className={classes.busy}>
      {isCleaningUp && 'Cleaning up… Escape to stop'}
      {!isCleaningUp &&
        (progress && progress.kind !== 'download'
          ? `${getProgressCount(progress)}…`
          : 'Working…')}
    </span>
  );
};
