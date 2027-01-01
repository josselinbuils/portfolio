import { faMusic, faPlus } from '@fortawesome/free-solid-svg-icons';
import { type FunctionComponent } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { PEAK_RATE, readPeaks } from '../../../engine/readPeaks';
import { pickAndAdd } from '../../../store/fileActions';
import { select } from '../../../store/filmActions';
import {
  useFilm,
  useMedia,
  useVideoApp,
  useVideoState,
} from '../../../store/VideoApp';
import { type Film } from '../../../types/Film';
import { type Media } from '../../../types/Media';
import { getFilmLength } from '../../../utils/places';
import { getMusicVolume } from '../../../utils/volumes';
import { keepFocus } from '../../ToolButton';
import classes from './MusicLane.module.css';

export type MusicLaneProps = { height: number; pixelsPerSecond: number };

const peaks = new WeakMap<Media, Promise<Float32Array>>();

export const MusicLane: FunctionComponent<MusicLaneProps> = ({
  height,
  pixelsPerSecond,
}) => {
  const app = useVideoApp();
  const film = useFilm((present) => present);
  const isSelected = useVideoState(
    ({ selection }) => selection?.kind === 'music',
  );
  const media = useMedia(film.music?.mediaId);

  return film.music ? (
    <button
      aria-pressed={isSelected}
      className={classes.music}
      onClick={() => select(app, { kind: 'music' })}
      onMouseDown={keepFocus}
      style={{ height }}
      type="button"
    >
      {media && (
        <Wave
          film={film}
          height={height}
          media={media}
          pixelsPerSecond={pixelsPerSecond}
        />
      )}
      <span>
        <FontAwesomeIcon icon={faMusic} />
        {media?.name}
      </span>
    </button>
  ) : (
    <button
      className={classes.empty}
      onClick={() => void pickAndAdd(app, ['audio'])}
      onMouseDown={keepFocus}
      style={{ height }}
      type="button"
    >
      <span>
        <FontAwesomeIcon icon={faPlus} />
        Add music
      </span>
    </button>
  );
};

type WaveProps = MusicLaneProps & { film: Film; media: Media };

/** The sound of the music, as loud as it will be in the film. */
const Wave: FunctionComponent<WaveProps> = ({
  film,
  height,
  media,
  pixelsPerSecond,
}) => {
  const [levels, setLevels] = useState<Float32Array>();
  const width = getFilmLength(film) * pixelsPerSecond;
  const step = Math.min(Math.max(Math.round(pixelsPerSecond / 10), 3), 6);

  useEffect(() => {
    let isShown = true;
    const reading = peaks.get(media) ?? readPeaks(media);

    peaks.set(media, reading);
    void reading.then((result) => {
      if (isShown) {
        setLevels(result);
      }
    });
    return () => {
      isShown = false;
    };
  }, [media]);

  const path = useMemo(() => {
    if (!levels || !film.music) {
      return '';
    }
    const lines: string[] = [];

    for (let x = 1; x < width; x += step) {
      const time = x / pixelsPerSecond;
      const level = Math.max(
        0,
        ...levels.subarray(
          Math.floor(time * PEAK_RATE),
          Math.ceil(((x + step) / pixelsPerSecond) * PEAK_RATE),
        ),
      );
      const half = Math.max(
        0.6,
        (level *
          getMusicVolume(film.music, film, media.duration, time) *
          height) /
          2,
      );
      lines.push(
        `M${x} ${(height / 2 - half).toFixed(1)}v${(half * 2).toFixed(1)}`,
      );
    }
    return lines.join('');
  }, [film, height, levels, media, pixelsPerSecond, step, width]);

  return (
    <svg aria-hidden="true" height={height} width={width}>
      <path
        d={path}
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={Math.max(1.5, step - 1.5)}
      />
    </svg>
  );
};
