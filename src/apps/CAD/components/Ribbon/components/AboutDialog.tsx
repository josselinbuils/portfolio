import { faLock } from '@fortawesome/free-solid-svg-icons/faLock';
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons/faRightFromBracket';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Modal } from '@/platform/components/Modal/Modal';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { signOut } from '@/platform/services/session';

import { showError } from '../../../store/actions';
import { useProjectStore } from '../../../store/useProjectStore';
import classes from './AboutDialog.module.css';

const LIBRARIES = [
  { name: 'replicad', url: 'https://github.com/sgenoud/replicad' },
  { name: 'three.js', url: 'https://github.com/mrdoob/three.js' },
  { name: 'opentype.js', url: 'https://github.com/opentypejs/opentype.js' },
  { name: 'flatbush', url: 'https://github.com/mourner/flatbush' },
  { name: 'fflate', url: 'https://github.com/101arrowz/fflate' },
  {
    name: 'three-gpu-pathtracer',
    url: 'https://github.com/gkjohnson/three-gpu-pathtracer',
  },
  {
    name: 'Open Image Denoise',
    url: 'https://github.com/RenderKit/oidn-weights',
  },
  { name: 'oidn-webgpu', url: 'https://github.com/pissang/oidn-webgpu' },
];

export type AboutDialogProps = { onClose: () => void };

export const AboutDialog: FunctionComponent<AboutDialogProps> = ({
  onClose,
}) => {
  const isSignedIn = useProjectStore((state) => state.isSignedIn);
  const [licenses, setLicenses] = useState('Loading…');

  async function loadLicenses(): Promise<void> {
    try {
      setLicenses((await import('../../../licenses.txt?raw')).default);
    } catch {
      setLicenses('The licenses could not be loaded.');
    }
  }

  function leave(isEverywhere: boolean): void {
    onClose();
    signOut(isEverywhere).catch(showError);
  }

  return (
    <Modal onClose={onClose} title="CAD">
      <p>
        A parametric CAD editor. Everything runs in your browser: your files are
        {isSignedIn
          ? ' only sent to the server when you save them.'
          : ' not sent anywhere.'}{' '}
        The library asks step.parts for what you search, and GitHub for the
        files of its parts.
      </p>
      <h3 className={classes.title}>Geometry engine</h3>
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
      <h3 className={classes.title}>Libraries</h3>
      <ul className={classes.libraries}>
        {LIBRARIES.map(({ name, url }) => (
          <li key={name}>
            <Link url={url}>{name}</Link>
          </li>
        ))}
      </ul>
      <details onToggle={() => void loadLicenses()}>
        <summary className={classes.summary}>Full text of the licenses</summary>
        <pre className={classes.licenses}>{licenses}</pre>
      </details>
      <footer className={modalClasses.actions}>
        {isSignedIn ? (
          <>
            <button
              onClick={() => leave(true)}
              title="On all your computers"
              type="button"
            >
              Sign out everywhere
            </button>
            <button onClick={() => leave(false)} type="button">
              <FontAwesomeIcon icon={faRightFromBracket} />
              Sign out
            </button>
          </>
        ) : (
          <button
            onClick={() => {
              onClose();
              useProjectStore.setState({ dialog: { kind: 'signIn' } });
            }}
            type="button"
          >
            <FontAwesomeIcon icon={faLock} />
            Sign in
          </button>
        )}
      </footer>
    </Modal>
  );
};

const Link: FunctionComponent<{ url: string }> = ({ children, url }) => (
  <a
    className={classes.link}
    href={url}
    rel="noopener noreferrer"
    target="_blank"
  >
    {children}
  </a>
);
