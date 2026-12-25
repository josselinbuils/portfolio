import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import classes from './AboutDialog.module.css';

const LIBRARIES = [
  { name: 'replicad', url: 'https://github.com/sgenoud/replicad' },
  { name: 'three.js', url: 'https://github.com/mrdoob/three.js' },
  { name: 'opentype.js', url: 'https://github.com/opentypejs/opentype.js' },
  { name: 'flatbush', url: 'https://github.com/mourner/flatbush' },
];

export type AboutDialogProps = { onClose: () => void };

export const AboutDialog: FunctionComponent<AboutDialogProps> = ({
  onClose,
}) => {
  const [licenses, setLicenses] = useState('Loading…');

  async function loadLicenses(): Promise<void> {
    try {
      setLicenses((await import('../../../licenses.txt?raw')).default);
    } catch {
      setLicenses('The licenses could not be loaded.');
    }
  }

  return (
    <dialog
      aria-labelledby="cad-about-title"
      className={classes.dialog}
      closedby="any"
      onClose={onClose}
      // The keys are not shortcuts here
      onKeyDown={(event) => event.stopPropagation()}
      ref={showModal}
    >
      <div className={classes.content}>
        <header className={classes.header}>
          <h2 id="cad-about-title">CADEditor</h2>
          <form method="dialog">
            <button aria-label="Close" title="Close (Esc)" type="submit">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </form>
        </header>
        <p>
          A parametric CAD editor. Everything runs in your browser: your files
          are not sent anywhere.
        </p>
        <h3>Geometry engine</h3>
        <p>
          <Link url="https://github.com/Open-Cascade-SAS/OCCT/tree/b8f597c677811d1f9f4d8a97f5ae2825c0353a42">
            Open CASCADE Technology 8.0.1
          </Link>
          , © OPEN CASCADE S.A.S., under the LGPL 2.1 with the Open CASCADE
          exception. It is not modified, and is built with{' '}
          <Link url="https://github.com/sgenoud/replicad/tree/v1.2.1/packages/replicad-opencascadejs">
            replicad-opencascadejs
          </Link>{' '}
          and{' '}
          <Link url="https://github.com/taucad/opencascade.js/tree/v3.1.0">
            opencascade.js
          </Link>
          .
        </p>
        <h3>Libraries</h3>
        <ul className={classes.libraries}>
          {LIBRARIES.map(({ name, url }) => (
            <li key={name}>
              <Link url={url}>{name}</Link>
            </li>
          ))}
        </ul>
        <details onToggle={() => void loadLicenses()}>
          <summary>Full text of the licenses</summary>
          <pre className={classes.licenses}>{licenses}</pre>
        </details>
      </div>
    </dialog>
  );
};

const Link: FunctionComponent<{ url: string }> = ({ children, url }) => (
  <a href={url} rel="noopener noreferrer" target="_blank">
    {children}
  </a>
);

function showModal(dialog: HTMLDialogElement | null): void {
  dialog?.showModal();
}
