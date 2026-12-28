import { type FunctionComponent } from 'preact';

import { Spinner } from '@/platform/components/Spinner/Spinner';

import { escape } from '../../../store/actions';
import { isImporting, isLoading } from '../../../store/isLoading';
import { useCADStore } from '../../../store/useCADStore';
import { useProgressStore } from '../../../store/useProgressStore';
import { type Progress } from '../../../types/Progress';
import { getProgressCount } from '../../../utils/getProgressCount';
import classes from './LoadingStatus.module.css';

/** Over the 3D view, as long as it does not show what is being opened. */
export const LoadingStatus: FunctionComponent = () => {
  const hasKernel = useCADStore(({ model }) => model !== undefined);
  const isShown = useCADStore(isLoading);
  const isStoppable = useCADStore(isImporting);
  const progress = useProgressStore((state) => state.progress);

  if (!isShown && progress?.kind !== 'download') {
    return null;
  }
  return (
    <div className={classes.loadingStatus}>
      <div className={classes.spinner}>
        <Spinner color="var(--cad-accent)" />
      </div>
      <p className={classes.title} role="status">
        {getTitle(progress, hasKernel, isStoppable)}
      </p>
      <progress
        aria-label="Loading"
        className={classes.progress}
        value={getValue(progress, isStoppable)}
      />
      <p className={classes.detail}>{getDetail(progress)}</p>
      {isStoppable && (
        <button onClick={escape} title="Stop (Esc)" type="button">
          Stop
        </button>
      )}
    </div>
  );
};

function getDetail(progress: Progress | undefined): string {
  if (!progress || progress.kind === 'download') {
    return progress?.name ?? '';
  }
  return `${getProgressCount(progress)}: ${progress.name}`;
}

function getTitle(
  progress: Progress | undefined,
  hasKernel: boolean,
  isAddingFile: boolean,
): string {
  switch (progress?.kind) {
    case 'body':
      return 'Drawing the bodies…';
    case 'download':
      return 'Downloading…';
    case 'step':
      return isAddingFile ? 'Importing the file…' : 'Building the project…';
    default:
      return hasKernel ? 'Opening…' : 'Loading the CAD kernel…';
  }
}

/** The steps, then the bodies. Undefined when the duration is not known. */
function getValue(
  progress: Progress | undefined,
  isAddingFile: boolean,
): number | undefined {
  if (
    !progress ||
    progress.kind === 'download' ||
    (progress.kind === 'step' && isAddingFile)
  ) {
    return undefined;
  }
  const { index, kind, total } = progress;
  return (index / total + (kind === 'body' ? 1 : 0)) / 2;
}
