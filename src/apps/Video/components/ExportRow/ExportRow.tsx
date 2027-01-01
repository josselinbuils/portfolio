import {
  faCheck,
  faDownload,
  faShareNodes,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { getExportSize } from '../../engine/exportFilm';
import {
  closeExport,
  getFileName,
  saveExport,
} from '../../store/exportActions';
import { edit } from '../../store/filmActions';
import { type Exporting, useFilm, useVideoApp } from '../../store/VideoApp';
import { formatTime } from '../../utils/formatTime';
import { type Definition } from '../../utils/frame';
import { getFilmLength } from '../../utils/places';
import { Choice } from '../Choice';
import { TextField } from '../TextField';
import { ToolButton } from '../ToolButton';
import classes from './ExportRow.module.css';

const DEFINITIONS: { name: string; use: string; value: Definition }[] = [
  { name: '720p', use: 'To send', value: 720 },
  { name: '1080p', use: 'For a screen', value: 1080 },
  { name: '4K', use: 'For a TV', value: 2160 },
];

/** In the place of the black row, so that the picture stays in sight. */
export const ExportRow: FunctionComponent<{ exporting: Exporting }> = ({
  exporting,
}) => {
  const app = useVideoApp();
  const film = useFilm((present) => present);
  const { definition, file, progress, status } = exporting;
  const getMegabytes = (value: Definition) =>
    `${Math.max(1, Math.round(getExportSize(film, value) / 1_000_000))} MB`;
  const description = `${
    DEFINITIONS.find(({ value }) => value === definition)!.name
  }, ${getMegabytes(definition)}`;
  const cancelButton = (
    <ToolButton
      icon={faXmark}
      label="Cancel"
      onClick={() => closeExport(app)}
    />
  );

  return (
    <section
      aria-label="Export"
      className={cn(classes.exportRow, classes[status])}
    >
      {status === 'asking' && (
        <>
          <div className={classes.title}>
            <b>Export</b>
            <span>MP4, {formatTime(getFilmLength(film))}</span>
          </div>
          <div className={classes.name}>
            <span>Name</span>
            <TextField
              label="Name"
              maxLength={40}
              onChange={(name) =>
                edit(app, (present) => ({ ...present, name }), 'name')
              }
              value={film.name}
            />
          </div>
          <Choice
            className={classes.definitions}
            label="Size"
            onChange={(value) =>
              app.setState({ exporting: { ...exporting, definition: value } })
            }
            options={DEFINITIONS.map(({ name, use, value }) => ({
              content: (
                <>
                  <b>{name}</b>
                  <span>{getMegabytes(value)}</span>
                  <span>{use}</span>
                </>
              ),
              value,
            }))}
            value={definition}
          />
          {cancelButton}
          <ToolButton
            className={classes.main}
            icon={faDownload}
            label="Save"
            onClick={() => void saveExport(app)}
          />
        </>
      )}
      {status === 'saving' && (
        <>
          <div className={classes.title}>
            <b>Saving</b>
            <span>{description}</span>
          </div>
          <div
            aria-label="Part of the film that is saved"
            aria-valuenow={Math.round(progress * 100)}
            className={classes.progress}
            role="progressbar"
          >
            <i style={{ transform: `scaleX(${progress})` }} />
          </div>
          <b className={classes.percent}>{Math.floor(progress * 100)}%</b>
          {cancelButton}
        </>
      )}
      {status === 'saved' && (
        <>
          <div className={classes.title}>
            <b>Your film is ready</b>
            <span>
              {getFileName(film)}, {description}
            </span>
          </div>
          {file && canShare(file) && (
            <ToolButton
              icon={faShareNodes}
              label="Share"
              onClick={() =>
                navigator.share({ files: [file] }).catch(() => {
                  // The visitor has changed their mind
                })
              }
            />
          )}
          <ToolButton
            className={classes.main}
            icon={faCheck}
            label="Done"
            onClick={() => closeExport(app)}
          />
        </>
      )}
    </section>
  );
};

/** Such as with the photos of a phone. */
function canShare(file: File): boolean {
  return (
    'canShare' in navigator &&
    matchMedia('(pointer: coarse)').matches &&
    navigator.canShare({ files: [file] })
  );
}
