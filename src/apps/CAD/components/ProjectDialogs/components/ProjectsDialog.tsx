import { faFileZipper } from '@fortawesome/free-solid-svg-icons/faFileZipper';
import { faRightFromBracket } from '@fortawesome/free-solid-svg-icons/faRightFromBracket';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import { type FunctionComponent } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { download } from '@/platform/utils/download';

import {
  changeProject,
  getCurrentProject,
  refreshProjects,
  signOut,
  zipProjects,
} from '../../../store/projectActions';
import { useProjectStore } from '../../../store/useProjectStore';
import { formatDate } from '../../../utils/formatDate';
import { getPictureUrl } from '../../../utils/projectClient';
import { Modal } from '../../Modal/Modal';
import modalClasses from '../../Modal/Modal.module.css';
import { useTask } from '../useTask';
import { ProjectCard } from './ProjectCard';
import { ProjectPicture } from './ProjectPicture';
import classes from './ProjectsDialog.module.css';

export type ProjectsDialogProps = { onClose: () => void };

const DAY_MS = 24 * 60 * 60 * 1000;
const TRASH_DAYS = 30;

export const ProjectsDialog: FunctionComponent<ProjectsDialogProps> = ({
  onClose,
}) => {
  const projects = useProjectStore((state) => state.projects);
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const task = useTask();
  const { error, isRunning, run } = task;
  useEffect(() => {
    refreshProjects().catch(console.error);
  }, []);

  const currentId = getCurrentProject()?.id;
  const [shownProjects, trashedProjects] = [false, true].map((isTrashed) =>
    projects.filter(({ trashedAt }) => (trashedAt !== undefined) === isTrashed),
  );

  return (
    <Modal onClose={onClose} title={isTrashOpen ? 'Trash' : 'Projects'}>
      {error && (
        <p className={modalClasses.error} role="alert">
          {error}
        </p>
      )}
      {isTrashOpen ? (
        <>
          <p className={modalClasses.note}>
            {trashedProjects.length > 0
              ? `They are deleted after ${TRASH_DAYS} days.`
              : 'There is nothing in the trash.'}
          </p>
          <ul className={classes.projects}>
            {trashedProjects.map(({ id, latestVersion, name, trashedAt }) => (
              <li className={classes.project} key={id}>
                <ProjectPicture src={getPictureUrl(id, latestVersion)} />
                <span className={classes.name}>{name}</span>
                <span className={classes.date}>
                  Until{' '}
                  {formatDate(
                    new Date(
                      Date.parse(trashedAt!) + TRASH_DAYS * DAY_MS,
                    ).toISOString(),
                  )}
                </span>
                <button
                  className={classes.restore}
                  disabled={isRunning}
                  onClick={() =>
                    void run(async () =>
                      changeProject(id, { isTrashed: false }),
                    )
                  }
                  type="button"
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {shownProjects.length === 0 && (
            <p className={modalClasses.note}>
              Save the open document to start a project.
            </p>
          )}
          <ul className={classes.projects}>
            {shownProjects.map((project) => (
              <ProjectCard
                isCurrent={project.id === currentId}
                key={project.id}
                onClose={onClose}
                project={project}
                task={task}
              />
            ))}
          </ul>
        </>
      )}
      <footer className={classes.footer}>
        {isTrashOpen ? (
          <button onClick={() => setIsTrashOpen(false)} type="button">
            Back to the projects
          </button>
        ) : (
          <>
            <button
              disabled={isRunning || shownProjects.length === 0}
              onClick={() =>
                void run(async () => {
                  const date = new Date().toISOString().slice(0, 10);
                  download(`CAD projects ${date}.zip`, await zipProjects());
                })
              }
              title="The last version of each project, in a zip file"
              type="button"
            >
              <FontAwesomeIcon icon={faFileZipper} />
              Download all
            </button>
            <button onClick={() => setIsTrashOpen(true)} type="button">
              <FontAwesomeIcon icon={faTrashCan} />
              Trash
            </button>
            <button
              className={classes.signOut}
              disabled={isRunning}
              onClick={() => void run(async () => signOut())}
              type="button"
            >
              <FontAwesomeIcon icon={faRightFromBracket} />
              Sign out
            </button>
          </>
        )}
      </footer>
    </Modal>
  );
};
