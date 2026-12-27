import { faFolderOpen } from '@fortawesome/free-regular-svg-icons/faFolderOpen';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons/faTrashCan';
import { faBan } from '@fortawesome/free-solid-svg-icons/faBan';
import { faBroom } from '@fortawesome/free-solid-svg-icons/faBroom';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  cleanUp,
  deleteFeature,
  editFeature,
  toggleSuppressed,
} from '../../store/actions';
import { isImporting } from '../../store/isImporting';
import { useCADStore } from '../../store/useCADStore';
import { applyDraft } from '../../utils/features';
import { Icon } from '../Icon';
import { SketchDetails } from './components/SketchDetails';
import classes from './Timeline.module.css';

/** Every operation of the document, in the order they are applied. */
export const Timeline: FunctionComponent = () => {
  const state = useCADStore();
  const { draft, history, isBusy, model, notice, selectedFeatureId } = state;
  const listRef = useRef<HTMLOListElement>(null);

  const features = history.present;
  const draftFeature = draft?.present;
  const activeId = draftFeature?.id ?? selectedFeatureId;
  const selectedFeature = draftFeature
    ? undefined
    : features.find(({ id }) => id === selectedFeatureId);
  const error = activeId === undefined ? undefined : model?.errors[activeId];

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeId]);

  return (
    <footer className={classes.timeline}>
      <ol aria-label="Timeline" className={classes.list} ref={listRef}>
        {applyDraft(features, draftFeature).map(
          ({ id, name, suppressed, type }) => {
            const itemError = model?.errors[id];

            return (
              <li key={id}>
                <button
                  aria-label={name}
                  aria-pressed={id === activeId}
                  className={cn(classes.feature, {
                    [classes.failed]: itemError,
                    [classes.suppressed]: suppressed,
                  })}
                  disabled={draftFeature !== undefined}
                  onClick={() =>
                    useCADStore.setState({ selectedFeatureId: id })
                  }
                  onDblClick={() => editFeature(id)}
                  title={itemError ? `${name}: ${itemError}` : name}
                  type="button"
                >
                  {type === 'import' ? (
                    <FontAwesomeIcon icon={faFolderOpen} />
                  ) : (
                    <Icon name={type} />
                  )}
                </button>
              </li>
            );
          },
        )}
      </ol>
      <div className={classes.details}>
        {isBusy && model && (
          <span className={classes.busy} role="status">
            {getProgress(state)}
          </span>
        )}
        {notice && !selectedFeature && <span role="status">{notice}</span>}
        {!isBusy && !draftFeature && !selectedFeature && (
          <button
            className={classes.cleanUp}
            disabled={features.length < 2}
            onClick={() => void cleanUp()}
            title="Merge the similar steps and remove the ones that change nothing"
            type="button"
          >
            <FontAwesomeIcon icon={faBroom} />
            Clean up
          </button>
        )}
        {draftFeature?.type === 'sketch' && (
          <SketchDetails sketch={draftFeature} />
        )}
        {selectedFeature && (
          <>
            <span className={cn(classes.name, { [classes.error]: error })}>
              {error ?? selectedFeature.name}
            </span>
            {selectedFeature.type !== 'import' && (
              <button
                onClick={() => editFeature(selectedFeature.id)}
                title="Edit (double-click)"
                type="button"
              >
                <FontAwesomeIcon icon={faPen} />
              </button>
            )}
            <button
              aria-pressed={selectedFeature.suppressed ?? false}
              onClick={() => toggleSuppressed(selectedFeature.id)}
              title="Suppress"
              type="button"
            >
              <FontAwesomeIcon icon={faBan} />
            </button>
            <button
              onClick={() => deleteFeature(selectedFeature.id)}
              title="Delete (Del)"
              type="button"
            >
              <FontAwesomeIcon icon={faTrashCan} />
            </button>
          </>
        )}
      </div>
    </footer>
  );
};

function getProgress(state: ReturnType<typeof useCADStore.getState>): string {
  if (state.isCleaningUp) {
    return 'Cleaning up… Escape to stop';
  }
  return isImporting(state) ? 'Importing… Escape to stop' : 'Working…';
}
