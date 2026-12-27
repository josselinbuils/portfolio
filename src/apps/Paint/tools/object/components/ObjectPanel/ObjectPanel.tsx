import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { useSelectionStore } from '../../../selection/useSelectionStore';
import { acceptDownload, stopVision } from '../../helpers/vision/vision';
import { useObjectStore } from '../../useObjectStore';
import classes from './ObjectPanel.module.css';

export type ObjectPanelProps = {
  /** Otherwise, the panel only shows what the models do. */
  isSelecting: boolean;
  isWand: boolean;
  onBlur: () => void;
  onCrop: () => void;
  onCutOut: () => void;
  onDelete: () => void;
  onDeselect: () => void;
  onErase: () => void;
};

export const ObjectPanel: FunctionComponent<ObjectPanelProps> = ({
  isSelecting,
  isWand,
  onBlur,
  onCrop,
  onCutOut,
  onDelete,
  onDeselect,
  onErase,
}) => {
  const downloadedMB = useObjectStore((state) => toMB(state.downloadedBytes));
  const downloadMB = useObjectStore((state) => toMB(state.downloadSize));
  const failure = useObjectStore((state) => state.failure);
  const ratio = useObjectStore((state) => state.ratio);
  const status = useObjectStore((state) => state.status);
  const tapLabel = useObjectStore((state) => state.tapLabel);
  const hasSelection = useSelectionStore((state) => state.selection !== null);
  const isDisabled = !hasSelection || status !== 'idle';
  const isDownloading = status === 'loading' && downloadedMB < downloadMB;

  return (
    <div
      aria-label={isSelecting ? 'Selection' : 'Progress'}
      className={classes.panel}
      role="group"
    >
      {status === 'consent' && (
        <>
          <p className={classes.message} role="status">
            <strong>
              This tool needs a download of {downloadMB} MB, once.
            </strong>{' '}
            The models come from Hugging Face or from this site and are checked
            by hash. They run on this device: your image is not sent.{' '}
            <a href="/paint-licenses.txt" rel="noreferrer" target="_blank">
              Licenses
            </a>
          </p>
          <button
            className={cn(classes.button, classes.primary)}
            onClick={acceptDownload}
            ref={focus}
            type="button"
          >
            Download {downloadMB} MB
          </button>
          <button className={classes.button} onClick={stopVision} type="button">
            Not now
          </button>
        </>
      )}
      {status === 'loading' && (
        <>
          <p className={classes.message} role="status">
            {isDownloading ? 'Downloading the models…' : 'Starting the models…'}
          </p>
          {isDownloading && (
            <>
              <progress
                aria-label="Download"
                className={classes.progress}
                max={downloadMB}
                value={downloadedMB}
              />
              <span className={classes.size}>
                {downloadedMB} / {downloadMB} MB
              </span>
            </>
          )}
          <button className={classes.button} onClick={stopVision} type="button">
            Cancel
          </button>
        </>
      )}
      {status === 'enlarging' && (
        <>
          <p className={classes.message} role="status">
            Enlarging the image…
          </p>
          <progress
            aria-label="Enlargement"
            className={classes.progress}
            value={ratio}
          />
          <button className={classes.button} onClick={stopVision} type="button">
            Cancel
          </button>
        </>
      )}
      {!['consent', 'enlarging', 'loading'].includes(status) && (
        <>
          {isWand && (
            <button
              className={cn(classes.button, classes.primary)}
              disabled={isDisabled}
              onClick={onErase}
              type="button"
            >
              Erase
            </button>
          )}
          {isSelecting && (
            <>
              <button
                className={classes.button}
                disabled={isDisabled}
                onClick={onCutOut}
                title="Make everything transparent except the selection"
                type="button"
              >
                Cut out
              </button>
              <button
                className={classes.button}
                disabled={isDisabled}
                onClick={onCrop}
                title="Keep only the part of the image around the selection"
                type="button"
              >
                Crop
              </button>
            </>
          )}
          {isWand && (
            <button
              className={classes.button}
              disabled={isDisabled}
              onClick={onBlur}
              title="Blur the rest, more or less depending on its distance"
              type="button"
            >
              Blur background
            </button>
          )}
          {isWand &&
            ([1, 0] as const).map((label) => (
              <button
                aria-pressed={tapLabel === label}
                className={cn(classes.button, classes.touchOnly)}
                disabled={!hasSelection}
                key={label}
                onClick={() =>
                  useObjectStore.setState({
                    tapLabel: tapLabel === label ? undefined : label,
                  })
                }
                type="button"
              >
                {label ? 'Add part' : 'Remove part'}
              </button>
            ))}
          {isSelecting && (
            <>
              {!isWand && (
                <button
                  className={cn(classes.button, classes.touchOnly)}
                  disabled={isDisabled}
                  onClick={onDelete}
                  type="button"
                >
                  Delete
                </button>
              )}
              <button
                className={cn(classes.button, classes.touchOnly)}
                onClick={onDeselect}
                type="button"
              >
                Deselect
              </button>
            </>
          )}
          {failure ? (
            <>
              <p className={cn(classes.message, classes.failure)} role="alert">
                {failure.message}
              </p>
              {failure.retry && (
                <button
                  className={classes.button}
                  onClick={failure.retry}
                  type="button"
                >
                  Retry
                </button>
              )}
            </>
          ) : (
            <p
              className={cn(classes.message, {
                [classes.hint]: status === 'idle',
              })}
              role="status"
            >
              {status === 'segmenting' && 'Looking for the object…'}
              {status === 'blurring' && 'Blurring the background…'}
              {status === 'filling' && 'Filling the hole…'}
              {status === 'idle' && getHint(isWand, hasSelection)}
              {status === 'idle' && isWand && hasSelection && (
                <span className={classes.keysHint}>
                  {' '}
                  Shift+click adds a part, Alt+click removes one.
                </span>
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
};

function focus(element: HTMLElement | null): void {
  element?.focus();
}

function getHint(isWand: boolean, hasSelection: boolean): string {
  if (hasSelection) {
    return 'Drag it to move it.';
  }
  return isWand
    ? 'Click an object to select it, then move it, erase it or cut it out.'
    : 'Select a part of the image, then move it, copy it, cut it out or crop to it.';
}

function toMB(bytes: number): number {
  return Math.round(bytes / 1e6);
}
