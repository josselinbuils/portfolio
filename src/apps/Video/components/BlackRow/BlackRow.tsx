import {
  faFile,
  faFilm,
  faScissors,
  faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { type FunctionComponent } from 'preact';

import { formatLength, useSettings } from '../../hooks/useSettings';
import { leaveFilm } from '../../store/fileActions';
import { deleteSelected, select, split } from '../../store/filmActions';
import {
  useFilm,
  useMedia,
  useVideoApp,
  useVideoState,
} from '../../store/VideoApp';
import { canDelete } from '../../utils/editFilm';
import { formatTime } from '../../utils/formatTime';
import { getClipLength } from '../../utils/places';
import { AddButtons } from '../AddButtons';
import { ToolButton } from '../ToolButton';
import classes from './BlackRow.module.css';

/** Sets what is black in the timeline, or the film. */
export const BlackRow: FunctionComponent<{ isPhone: boolean }> = ({
  isPhone,
}) => {
  const app = useVideoApp();
  const film = useFilm((present) => present);
  const selection = useVideoState((state) => state.selection);
  const tool = useVideoState((state) => state.tool);
  const settings = useSettings();
  const { name, under } = useSelectedName();

  const filmButton = (
    <ToolButton
      icon={faFilm}
      isPressed={!selection}
      label="Film"
      onClick={() => select(app, undefined)}
    />
  );
  const splitButton = (
    <ToolButton
      disabled={selection !== undefined && selection.kind !== 'clip'}
      icon={faScissors}
      label="Split"
      onClick={() => split(app)}
      title="Split at the black line (S)"
    />
  );
  const lastButton = selection ? (
    <ToolButton
      disabled={!canDelete(film, selection)}
      icon={faTrash}
      label="Delete"
      onClick={() => deleteSelected(app)}
      title="Delete (Del)"
    />
  ) : (
    <ToolButton
      icon={faFile}
      label="New"
      onClick={() => leaveFilm(app)}
      title="Make another film. This one is kept until then."
    />
  );

  if (!isPhone) {
    return (
      <section aria-label="Settings" className={classes.blackRow}>
        {filmButton}
        <div className={classes.name}>
          <b>{name}</b>
          <span>{under}</span>
        </div>
        <div className={classes.settings}>
          {settings.map(({ control, hasLabel, isWide, label, ...setting }) => (
            <div
              key={setting.name}
              style={{ gridColumn: isWide ? 'span 2' : undefined }}
            >
              {!hasLabel && <span className={classes.label}>{label}</span>}
              {control}
            </div>
          ))}
        </div>
        {splitButton}
        {lastButton}
      </section>
    );
  }
  // The name is set while the film is exported
  const tabs = selection
    ? settings
    : settings.filter((setting) => setting.name !== 'name');
  const openTab = tabs.find((setting) => setting.name === tool) ?? tabs.at(0);

  return (
    <section aria-label="Settings" className={classes.phoneTools}>
      <div>
        {filmButton}
        {selection ? (
          <>
            {selection.kind === 'clip' && splitButton}
            {tabs.map(({ icon, label, name: tabName, shortLabel }) => (
              <ToolButton
                icon={icon}
                isPressed={tabName === openTab?.name}
                key={tabName}
                label={shortLabel ?? label}
                onClick={() => app.setState({ tool: tabName })}
              />
            ))}
          </>
        ) : (
          <AddButtons />
        )}
        {lastButton}
      </div>
      <div>{openTab?.control}</div>
    </section>
  );
};

function useSelectedName(): { name: string; under: string } {
  const film = useFilm((present) => present);
  const selection = useVideoState((state) => state.selection);
  const id = selection && 'id' in selection ? selection.id : undefined;
  const clip = film.clips.find((someClip) => someClip.id === id);
  const text = film.texts.find((someText) => someText.id === id);
  const clipName = useMedia(clip?.mediaId)?.name;
  const musicName = useMedia(film.music?.mediaId)?.name;
  const clipCount = film.clips.length;

  if (clip) {
    return {
      name: clipName ?? 'Clip',
      under: formatLength(getClipLength(clip)),
    };
  }
  if (text) {
    return { name: 'Text', under: `at ${formatTime(text.at)}` };
  }
  return selection?.kind === 'music'
    ? { name: 'Music', under: musicName ?? '' }
    : {
        name: 'Whole film',
        under: `${clipCount} ${clipCount > 1 ? 'clips' : 'clip'}`,
      };
}
