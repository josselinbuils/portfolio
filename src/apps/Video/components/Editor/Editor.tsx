import {
  faArrowUpFromBracket,
  faRotateLeft,
  faRotateRight,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import cn from 'classnames';
import { type FunctionComponent, type JSX } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { LabelledButton } from '@/platform/components/LabelledButton';
import { useMediaQuery } from '@/platform/hooks/useMediaQuery';

import { askExport } from '../../store/exportActions';
import { moveInHistory } from '../../store/filmActions';
import { useFilm, useVideoApp, useVideoState } from '../../store/VideoApp';
import { AddButtons } from '../AddButtons';
import { BlackRow } from '../BlackRow/BlackRow';
import { ExportRow } from '../ExportRow/ExportRow';
import { Preview } from '../Preview/Preview';
import { Timeline } from '../Timeline/Timeline';
import { ToolButton } from '../ToolButton';
import {
  ClipButton,
  PlayButton,
  SoundButton,
  Times,
} from '../Transport/Transport';
import classes from './Editor.module.css';

export type EditorProps = {
  isPhone: boolean;
  /** The window moves with what is empty around the name of the film. */
  onMoveStart: (event: PointerEvent) => void;
};

export const Editor: FunctionComponent<EditorProps> = ({
  isPhone,
  onMoveStart,
}) => {
  const exporting = useVideoState((state) => state.exporting);
  const isShort = useMediaQuery('(max-height: 820px)');
  const isUpright = useFilm(({ ratio }) => ratio !== '16:9');
  const name = useFilm((film) => film.name).trim() || 'Untitled';
  const isCompact = isShort || isUpright;
  const row = exporting ? (
    <ExportRow exporting={exporting} />
  ) : (
    <BlackRow isPhone={isPhone} />
  );
  const isPaused = exporting !== undefined;

  if (isPhone) {
    return (
      <div
        className={cn(classes.phone, {
          [classes.compact]: isCompact,
          [classes.exporting]: isPaused,
        })}
      >
        <header inert={isPaused}>
          <h2>{name}</h2>
          <HistoryButton direction="undo" />
          <HistoryButton direction="redo" />
          <ExportButton />
        </header>
        <div className={classes.picture} inert={isPaused}>
          <Preview />
        </div>
        <div className={classes.transport} inert={isPaused}>
          <Times />
          <div>
            <ClipButton direction={-1} />
            <PlayButton />
            <ClipButton direction={1} />
          </div>
          <SoundButton />
        </div>
        {row}
        <Timeline isCompact={isCompact} isPhone />
        <Message />
      </div>
    );
  }
  return (
    <div className={cn(classes.editor, { [classes.exporting]: isPaused })}>
      <div className={classes.left} inert={isPaused}>
        <div>
          <AddButtons />
        </div>
        <div>
          <HistoryButton direction="undo" hasLabel />
          <HistoryButton direction="redo" hasLabel />
        </div>
      </div>
      <div className={classes.picture} inert={isPaused}>
        <Preview />
      </div>
      <div className={classes.right} inert={isPaused}>
        <ExportButton />
        <div className={classes.now} onPointerDown={onMoveStart}>
          <b>{name}</b>
          <Times />
        </div>
        <PlayButton />
        <div>
          <ClipButton direction={-1} />
          <ClipButton direction={1} />
          <SoundButton />
        </div>
      </div>
      <div className={classes.row}>{row}</div>
      <div className={classes.timeline} inert={isPaused}>
        <Timeline />
      </div>
      <Message />
    </div>
  );
};

const ExportButton: FunctionComponent = () => {
  const app = useVideoApp();

  return (
    <button
      className={classes.export}
      onClick={() => askExport(app)}
      type="button"
    >
      <FontAwesomeIcon icon={faArrowUpFromBracket} />
      Export
    </button>
  );
};

const HistoryButton: FunctionComponent<{
  direction: 'redo' | 'undo';
  hasLabel?: boolean;
}> = ({ direction, hasLabel = false }) => {
  const app = useVideoApp();
  const isUndo = direction === 'undo';
  const canMove = useVideoState(
    ({ history }) => history[isUndo ? 'past' : 'future'].length > 0,
  );
  const props = {
    disabled: !canMove,
    icon: isUndo ? faRotateLeft : faRotateRight,
    label: isUndo ? 'Undo' : 'Redo',
    onClick: () => moveInHistory(app, direction),
  };

  return hasLabel ? <ToolButton {...props} /> : <LabelledButton {...props} />;
};

const Message: FunctionComponent = (): JSX.Element | null => {
  const app = useVideoApp();
  const message = useVideoState((state) => state.message);

  return message ? (
    <div className={classes.message} role="alert">
      {message}
      <LabelledButton
        icon={faXmark}
        label="Close"
        onClick={() => app.setState({ message: undefined })}
      />
    </div>
  ) : null;
};
