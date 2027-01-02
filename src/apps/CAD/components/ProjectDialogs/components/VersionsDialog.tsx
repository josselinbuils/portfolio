import { faShapes } from '@fortawesome/free-solid-svg-icons/faShapes';
import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Modal } from '@/platform/components/Modal/Modal';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { useTask } from '@/platform/hooks/useTask';

import { showError } from '../../../store/actions';
import {
  getCurrentProject,
  leaveDocument,
  openProject,
  refreshProjects,
} from '../../../store/projectActions';
import { useProjectStore } from '../../../store/useProjectStore';
import { type Project, type ProjectVersion } from '../../../types/Project';
import { formatDate } from '../../../utils/formatDate';
import { getPictureUrl, getVersions } from '../../../utils/projectClient';
import { ProjectPicture } from './ProjectPicture';
import classes from './VersionsDialog.module.css';

export type VersionsDialogProps = { onClose: () => void; project: Project };

export const VersionsDialog: FunctionComponent<VersionsDialogProps> = ({
  onClose,
  project,
}) => {
  const { id, name, sampleVersion } = project;
  const openedVersion = useProjectStore(
    ({ openedVersions }) => openedVersions[id]?.version,
  );
  const [versions, setVersions] = useState<ProjectVersion[]>();
  const { error, isRunning, run } = useTask();
  const isOpen = getCurrentProject()?.id === id;

  useEffect(() => {
    void run(async () => {
      await refreshProjects();
      setVersions(await getVersions(id));
    });
    // oxlint-disable-next-line react/exhaustive-deps -- Only once
  }, [id]);

  return (
    <Modal onClose={onClose} title={`Versions of ${name}`} width={52}>
      <p className={modalClasses.note}>
        Each save adds a version. The last 50 are kept.
      </p>
      {error && (
        <p className={modalClasses.error} role="alert">
          {error}
        </p>
      )}
      <ol className={classes.versions}>
        {versions?.map(({ number, savedAt, stepCount }) => (
          <li className={classes.version} key={number}>
            <ProjectPicture
              className={classes.picture}
              src={getPictureUrl(id, number)}
            />
            <span className={classes.text}>
              <strong>{formatDate(savedAt, true)}</strong>
              <br />
              <span className={modalClasses.note}>
                Version {number}, {stepCount} step{stepCount === 1 ? '' : 's'}
              </span>
            </span>
            {number === sampleVersion && (
              <span className={classes.sample}>
                <FontAwesomeIcon icon={faShapes} />
                Shown to visitors
              </span>
            )}
            {isOpen && number === openedVersion ? (
              <span className={modalClasses.note}>Open now</span>
            ) : (
              <button
                aria-label={`Open version ${number}`}
                className={classes.open}
                disabled={isRunning}
                onClick={() => {
                  onClose();
                  leaveDocument(() =>
                    openProject(project, number).catch(showError),
                  );
                }}
                type="button"
              >
                Open
              </button>
            )}
          </li>
        ))}
      </ol>
      <p className={modalClasses.note}>
        An older version opens without replacing anything: it becomes the latest
        one only if you save it.
      </p>
    </Modal>
  );
};
