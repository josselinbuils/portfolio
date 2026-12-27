import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faClockRotateLeft } from '@fortawesome/free-solid-svg-icons/faClockRotateLeft';
import { faCloudArrowUp } from '@fortawesome/free-solid-svg-icons/faCloudArrowUp';
import { faCopy } from '@fortawesome/free-solid-svg-icons/faCopy';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import { faShapes } from '@fortawesome/free-solid-svg-icons/faShapes';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { exportProject, showError } from '../../store/actions';
import {
  changeProject,
  getCurrentProject,
  isCurrentProjectSaved,
  saveProject,
} from '../../store/projectActions';
import { useCADStore } from '../../store/useCADStore';
import { useProjectStore } from '../../store/useProjectStore';
import { type ProjectChange } from '../../types/Project';
import { PopoverItem, PopoverMenu } from '../PopoverMenu/PopoverMenu';
import { Switch } from '../Switch/Switch';
import classes from './ProjectTitle.module.css';

type State = 'offline' | 'old' | 'saved' | 'saving' | 'unsaved';

/** The open project, in the title bar. Everything about it is in its menu. */
export const ProjectTitle: FunctionComponent = () => {
  const { openedVersions, saving } = useProjectStore();
  const { history } = useCADStore();
  const project = getCurrentProject();

  if (!project) {
    return (
      <button
        className={classes.button}
        onClick={() => void saveProject()}
        title="Save it online"
        type="button"
      >
        <Name
          name="New project"
          state={history.present.length > 0 ? 'unsaved' : undefined}
        />
      </button>
    );
  }
  const { id, latestVersion, name, sampleVersion } = project;
  const version = openedVersions[id]?.version ?? latestVersion;

  function change(projectChange: ProjectChange): void {
    changeProject(id, projectChange).catch(showError);
  }

  function getState(): State {
    if (saving) {
      return saving === 'offline' ? 'offline' : 'saving';
    }
    if (!isCurrentProjectSaved(id)) {
      return 'unsaved';
    }
    return version < latestVersion ? 'old' : 'saved';
  }

  return (
    <PopoverMenu
      button={
        <>
          <Name name={name} state={getState()} version={version} />
          <FontAwesomeIcon icon={faChevronDown} />
        </>
      }
      buttonClassName={classes.button}
      className={classes.menu}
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
        detail={latestVersion}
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
        onClick={() => useProjectStore.setState({ dialog: { kind: 'copy' } })}
      >
        Save a copy
      </PopoverItem>
      <PopoverItem
        detail=".cad"
        icon={faDownload}
        onClick={() => exportProject(name)}
      >
        Download
      </PopoverItem>
      <div className={classes.sample}>
        <div className={classes.choice}>
          <FontAwesomeIcon icon={faShapes} />
          <span className={classes.text}>
            Use as a sample
            <br />
            <span className={classes.note}>
              {getSampleNote(latestVersion, sampleVersion)}
            </span>
          </span>
          <Switch
            isOn={sampleVersion !== undefined}
            label="Use as a sample"
            onChange={(isOn) =>
              change({ sampleVersion: isOn ? latestVersion : null })
            }
          />
        </div>
        {sampleVersion !== undefined && sampleVersion < latestVersion && (
          <PopoverItem
            detail={`to version ${latestVersion}`}
            icon={faCloudArrowUp}
            onClick={() => change({ sampleVersion: latestVersion })}
          >
            Update the sample
          </PopoverItem>
        )}
      </div>
      <PopoverItem
        icon={faTrashCan}
        isDangerous
        onClick={() => change({ isTrashed: true })}
      >
        Move to the trash
      </PopoverItem>
    </PopoverMenu>
  );
};

type NameProps = { name: string; state?: State; version?: number };

const Name: FunctionComponent<NameProps> = ({ name, state, version }) => {
  const labels: Record<State, string> = {
    offline: 'Offline',
    old: `Version ${version}`,
    saved: 'Saved online',
    saving: 'Saving…',
    unsaved: 'Not saved',
  };

  return (
    <>
      {state && <span className={cn(classes.dot, classes[state])} />}
      <strong className={classes.name}>{name}</strong>
      {state && (
        <span
          className={classes.note}
          role="status"
          title={
            state === 'offline'
              ? 'Kept in this browser, and sent again once online'
              : undefined
          }
        >
          {labels[state]}
        </span>
      )}
    </>
  );
};

function getSampleNote(
  latestVersion: number,
  sampleVersion: number | undefined,
): string {
  if (sampleVersion === undefined) {
    return 'Only you can open it';
  }
  return sampleVersion < latestVersion
    ? `Visitors see version ${sampleVersion}`
    : 'Visitors see the latest version';
}
