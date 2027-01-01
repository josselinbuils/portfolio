import {
  faClockRotateLeft,
  faFolderOpen,
} from '@fortawesome/free-solid-svg-icons';
import { type ComponentProps, type FunctionComponent } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import {
  continueFilm,
  continueWithoutFiles,
  pickAndAdd,
  pickAndFind,
} from '../../store/fileActions';
import { useVideoApp, useVideoState } from '../../store/VideoApp';
import { formatTime } from '../../utils/formatTime';
import { getFilmLength } from '../../utils/places';
import classes from './StartScreen.module.css';

export type StartScreenProps = {
  coverProps: ComponentProps<'div'>;
  isDraggingFiles: boolean;
  isPhone: boolean;
  onAbout: () => void;
};

export const StartScreen: FunctionComponent<StartScreenProps> = ({
  coverProps,
  isDraggingFiles,
  isPhone,
  onAbout,
}) => {
  const app = useVideoApp();
  const isOpening = useVideoState((state) => state.isOpening);
  const message = useVideoState((state) => state.message);
  const missingFiles = useVideoState((state) => state.missingFiles);
  const savedFilm = useVideoState((state) => state.savedFilm)?.film;
  const canEdit = 'VideoDecoder' in window;
  const isMissing = missingFiles.length > 0;

  return (
    <div className={classes.startScreen}>
      <div>
        <h3>
          {isMissing
            ? 'Find your videos'
            : isPhone
              ? 'Add your videos'
              : 'Drop your videos here'}
        </h3>
        <p>
          {!canEdit
            ? 'This browser cannot edit videos. The last versions of Chrome, Edge, Safari and, on a computer, Firefox can.'
            : isMissing
              ? `The browser cannot open again: ${missingFiles.map(({ name }) => name).join(', ')}.`
              : 'Videos, pictures and music'}
        </p>
        {message && <p role="alert">{message}</p>}
        {canEdit && (
          <div className={classes.buttons}>
            <button
              className={classes.main}
              disabled={isOpening}
              onClick={() =>
                void (isMissing ? pickAndFind(app) : pickAndAdd(app))
              }
              type="button"
            >
              <FontAwesomeIcon icon={faFolderOpen} />
              {isOpening
                ? 'Opening…'
                : isMissing
                  ? 'Choose the files'
                  : 'Open videos'}
            </button>
            {isMissing && (
              <button
                className={classes.plain}
                onClick={() => continueWithoutFiles(app)}
                type="button"
              >
                Continue without them
              </button>
            )}
          </div>
        )}
      </div>
      {savedFilm && !isMissing && canEdit && (
        <button
          className={classes.saved}
          disabled={isOpening}
          onClick={() => void continueFilm(app)}
          type="button"
        >
          <FontAwesomeIcon icon={faClockRotateLeft} />
          <span>
            <b>Continue {savedFilm.name.trim() || 'your film'}</b>
            {formatTime(getFilmLength(savedFilm))}
          </span>
        </button>
      )}
      <button className={classes.about} onClick={onAbout} type="button">
        About
      </button>
      {isDraggingFiles && <div className={classes.cover} {...coverProps} />}
    </div>
  );
};
