import { faArrowLeft } from '@fortawesome/free-solid-svg-icons/faArrowLeft';
import { faArrowRight } from '@fortawesome/free-solid-svg-icons/faArrowRight';
import { faClockRotateLeft } from '@fortawesome/free-solid-svg-icons/faClockRotateLeft';
import { faCloudArrowUp } from '@fortawesome/free-solid-svg-icons/faCloudArrowUp';
import { faCopy } from '@fortawesome/free-solid-svg-icons/faCopy';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faEllipsis } from '@fortawesome/free-solid-svg-icons/faEllipsis';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { download } from '@/platform/utils/download';

import {
  changeProject,
  copyProject,
  openProject,
} from '../../../store/projectActions';
import { useProjectStore } from '../../../store/useProjectStore';
import { type Project, type ProjectChange } from '../../../types/Project';
import { formatDate } from '../../../utils/formatDate';
import { getDocument, getPictureUrl } from '../../../utils/projectClient';
import { PROJECT_EXTENSION } from '../../../utils/savedDocument';
import { PopoverItem, PopoverMenu } from '../../PopoverMenu/PopoverMenu';
import { Switch } from '../../Switch/Switch';
import { type Task } from '../useTask';
import { ProjectPicture } from './ProjectPicture';
import classes from './ProjectsDialog.module.css';

export type ProjectCardProps = {
  /** From its place, while it is dragged. */
  dragOffset?: { x: number; y: number };
  isCurrent: boolean;
  /** Whether it is what the new visitors see. */
  isDefault: boolean;
  onClose: () => void;
  /** Undefined for the first one. */
  onMoveLeft?: () => void;
  /** Undefined for the last one. */
  onMoveRight?: () => void;
  project: Project;
  task: Task;
};

export const ProjectCard: FunctionComponent<ProjectCardProps> = ({
  dragOffset,
  isCurrent,
  isDefault,
  onClose,
  onMoveLeft,
  onMoveRight,
  project,
  task: { isRunning, run },
}) => {
  const { id, latestVersion, name, sampleVersion, savedAt } = project;

  function change(projectChange: ProjectChange): void {
    void run(async () => changeProject(id, projectChange));
  }

  return (
    <li
      className={cn(classes.project, {
        [classes.current]: isCurrent,
        [classes.dragged]: dragOffset,
      })}
      data-project={id}
      style={{
        translate: dragOffset ? `${dragOffset.x}px ${dragOffset.y}px` : '',
      }}
    >
      <button
        className={classes.open}
        disabled={isRunning}
        onClick={() =>
          void run(async () => {
            await openProject(project);
            onClose();
          })
        }
        title={`Open ${name}`}
        type="button"
      >
        <ProjectPicture src={getPictureUrl(id, latestVersion)} />
        {isDefault && (
          <span
            className={classes.default}
            title="What the new visitors see when they open the app"
          >
            Default
          </span>
        )}
        <span className={classes.name}>{name}</span>
      </button>
      <span className={classes.date}>{formatDate(savedAt)}</span>
      <div className={classes.sample}>
        <Switch
          isOn={sampleVersion !== undefined}
          label={`Use ${name} as a sample`}
          onChange={(isOn) =>
            change({ sampleVersion: isOn ? latestVersion : null })
          }
        />
        Sample
        <PopoverMenu
          button={<FontAwesomeIcon icon={faEllipsis} />}
          buttonClassName={classes.more}
          className={classes.menu}
          label={`More about ${name}`}
        >
          <PopoverItem
            icon={faPen}
            onClick={() =>
              useProjectStore.setState({
                dialog: { kind: 'rename', projectId: id },
              })
            }
          >
            Rename
          </PopoverItem>
          <PopoverItem
            icon={faClockRotateLeft}
            onClick={() =>
              useProjectStore.setState({
                dialog: { kind: 'versions', projectId: id },
              })
            }
          >
            Versions
          </PopoverItem>
          <PopoverItem
            icon={faCopy}
            onClick={() => void run(async () => copyProject(project))}
          >
            Copy
          </PopoverItem>
          <PopoverItem
            icon={faDownload}
            onClick={() =>
              void run(async () =>
                download(
                  `${name}${PROJECT_EXTENSION}`,
                  new Blob([await getDocument(id, latestVersion)]),
                ),
              )
            }
          >
            Download
          </PopoverItem>
          {sampleVersion !== undefined && sampleVersion < latestVersion && (
            <PopoverItem
              icon={faCloudArrowUp}
              onClick={() => change({ sampleVersion: latestVersion })}
            >
              Update the sample
            </PopoverItem>
          )}
          {onMoveLeft && (
            <PopoverItem icon={faArrowLeft} onClick={onMoveLeft}>
              Move left
            </PopoverItem>
          )}
          {onMoveRight && (
            <PopoverItem icon={faArrowRight} onClick={onMoveRight}>
              Move right
            </PopoverItem>
          )}
          <PopoverItem
            icon={faTrashCan}
            isDangerous
            onClick={() => change({ isTrashed: true })}
          >
            Move to the trash
          </PopoverItem>
        </PopoverMenu>
      </div>
    </li>
  );
};
