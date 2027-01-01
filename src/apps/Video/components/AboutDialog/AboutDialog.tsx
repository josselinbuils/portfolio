import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import classes from './AboutDialog.module.css';

export const AboutDialog: FunctionComponent<{ onClose: () => void }> = ({
  onClose,
}) => {
  const [licenses, setLicenses] = useState('Loading…');

  return (
    <dialog
      aria-label="About Video"
      className={classes.aboutDialog}
      closedby="any"
      onClose={onClose}
      // The keys are not shortcuts here
      onKeyDown={(event) => event.stopPropagation()}
      ref={showModal}
    >
      <h2>Video</h2>
      <p>
        A video editor. Everything runs in your browser: your files are not sent
        anywhere. The last film is kept on this device.
      </p>
      <p>
        The files are read and written by{' '}
        <a
          href="https://mediabunny.dev"
          rel="noopener noreferrer"
          target="_blank"
        >
          Mediabunny
        </a>
        , under the Mozilla Public License 2.0, with the sound encoder of{' '}
        <a href="https://ffmpeg.org" rel="noopener noreferrer" target="_blank">
          FFmpeg
        </a>
        , under the LGPL 2.1, where the browser has none.
      </p>
      <details
        onToggle={() =>
          void import('../../licenses.txt?raw').then(
            (file) => setLicenses(file.default),
            () => setLicenses('The licenses could not be loaded.'),
          )
        }
      >
        <summary>Full text of the licenses</summary>
        <pre>{licenses}</pre>
      </details>
      <form method="dialog">
        <button type="submit">Close</button>
      </form>
    </dialog>
  );
};

function showModal(dialog: HTMLDialogElement | null): void {
  dialog?.showModal();
}
