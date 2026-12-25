import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { useSelectionStore } from '../../../selection/useSelectionStore';
import { acceptDownload, stopVision } from '../../helpers/vision/vision';
import { useObjectStore } from '../../useObjectStore';
import classes from './ObjectPanel.module.css';

const MODES = [
  { label: 'New', mode: 'new', title: 'Click an object to select it' },
  {
    label: 'Add',
    mode: 'add',
    title: 'Click what is missing, or a point to remove it (Shift)',
  },
  {
    label: 'Remove',
    mode: 'remove',
    title: 'Click what is in excess, or a point to remove it (Alt)',
  },
] as const;

export type ObjectPanelProps = {
  onErase: () => void;
};

export const ObjectPanel: FunctionComponent<ObjectPanelProps> = ({
  onErase,
}) => {
  const downloadedMB = useObjectStore((state) => toMB(state.downloadedBytes));
  const downloadMB = useObjectStore((state) => toMB(state.downloadSize));
  const failure = useObjectStore((state) => state.failure);
  const mode = useObjectStore((state) => state.mode);
  const status = useObjectStore((state) => state.status);
  const hasSelection = useSelectionStore((state) => state.selection !== null);
  const isDownloading = status === 'loading' && downloadedMB < downloadMB;

  return (
    <div aria-label="Smart select" className={classes.panel} role="group">
      {status === 'consent' && (
        <>
          <p className={classes.message} role="status">
            <strong>
              This tool needs a download of {downloadMB} MB, once.
            </strong>{' '}
            The models come from Hugging Face and are checked by hash. They run
            on this device: your image is not sent.{' '}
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
      {!['consent', 'loading'].includes(status) && (
        <>
          <div aria-label="Click mode" className={classes.modes} role="group">
            {MODES.map(({ label, mode: value, title }) => (
              <button
                aria-pressed={mode === value}
                className={cn(classes.button, {
                  [classes.active]: mode === value,
                })}
                key={value}
                onClick={() => useObjectStore.setState({ mode: value })}
                title={title}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className={cn(classes.button, classes.primary)}
            disabled={!hasSelection || status !== 'idle'}
            onClick={onErase}
            type="button"
          >
            Erase
          </button>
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
            <p className={classes.message} role="status">
              {status === 'segmenting' && 'Looking for the object…'}
              {status === 'filling' && 'Filling the hole…'}
              {status === 'idle' &&
                (hasSelection
                  ? 'Drag the object to move it, or erase it.'
                  : 'Click an object to select it, then move it or erase it.')}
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

function toMB(bytes: number): number {
  return Math.round(bytes / 1e6);
}
