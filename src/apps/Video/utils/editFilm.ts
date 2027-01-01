import { type Clip, type Film, type FilmText } from '../types/Film';
import { type Media } from '../types/Media';
import { type Selection } from '../types/Selection';
import { getFilmLength, getPlaces, getSourceTime, type Place } from './places';

export const FADE_S = 0.7;
export const TEXT_LENGTH_MIN = 0.5;
const CLIP_LENGTH_MIN = 0.3;
const PICTURE_LENGTH = 4;
/** In seconds, from both ends of the clip. */
const SPLIT_MARGIN = 0.15;
const TEXT_LENGTH = 2.5;

/** After the clip, or at the end. */
export function addClips(
  film: Film,
  medias: Media[],
  afterId: number | undefined,
): Film {
  const index = film.clips.findIndex(({ id }) => id === afterId);
  const firstId = getNextId(film);
  const clips = medias.map(({ duration, id }, mediaIndex): Clip => ({
    end: Number.isFinite(duration) ? duration : PICTURE_LENGTH,
    fade: 0,
    id: firstId + mediaIndex,
    mediaId: id,
    speed: 1,
    start: 0,
    volume: 100,
    x: 0.5,
    y: 0.5,
    zoom: 1,
  }));

  return {
    ...film,
    clips: film.clips.toSpliced(
      index === -1 ? film.clips.length : index + 1,
      0,
      ...clips,
    ),
  };
}

export function addText(film: Film, time: number): Film {
  const length = Math.min(TEXT_LENGTH, getFilmLength(film));

  return {
    ...film,
    texts: [
      ...film.texts,
      {
        at: Math.min(time, getFilmLength(film) - length),
        id: getNextId(film),
        length,
        size: 'M',
        text: 'New text',
        x: 0.5,
        y: 0.5,
      },
    ],
  };
}

export function canDelete(
  { clips }: Film,
  selection: Selection | undefined,
): boolean {
  return (
    selection !== undefined && (selection.kind !== 'clip' || clips.length > 1)
  );
}

export function changeClip(
  film: Film,
  id: number,
  change: Partial<Clip>,
): Film {
  return {
    ...film,
    clips: film.clips.map((clip) =>
      clip.id === id ? { ...clip, ...change } : clip,
    ),
  };
}

export function changeText(
  film: Film,
  id: number,
  change: Partial<FilmText>,
): Film {
  return {
    ...film,
    texts: film.texts.map((text) =>
      text.id === id ? { ...text, ...change } : text,
    ),
  };
}

export function deleteSelected(film: Film, selection: Selection): Film {
  if (selection.kind === 'music') {
    return { ...film, music: undefined };
  }
  const isKept = ({ id }: { id: number }) => id !== selection.id;

  return selection.kind === 'text'
    ? { ...film, texts: film.texts.filter(isKept) }
    : { ...film, clips: cutFirst(film.clips.filter(isKept)) };
}

export function getNextId({ clips, texts }: Film): number {
  return Math.max(0, ...[...clips, ...texts].map(({ id }) => id)) + 1;
}

export function getSplitPlace(
  { clips }: Film,
  time: number,
): Place | undefined {
  return getPlaces(clips).find(
    ({ end, from }) => time > from + SPLIT_MARGIN && time < end - SPLIT_MARGIN,
  );
}

export function moveClip(film: Film, id: number, index: number): Film {
  const { clips } = film;
  const clip = clips.find((someClip) => someClip.id === id)!;

  return {
    ...film,
    clips: cutFirst(
      clips.filter((someClip) => someClip !== clip).toSpliced(index, 0, clip),
    ),
  };
}

/** The second part has the id returned by `getNextId`. */
export function splitClip(film: Film, place: Place, time: number): Film {
  const { clip } = place;
  const cut = getSourceTime(place, time);

  return {
    ...film,
    clips: film.clips.flatMap((someClip) =>
      someClip === clip
        ? [
            { ...clip, end: cut },
            { ...clip, fade: 0, id: getNextId(film), start: cut },
          ]
        : [someClip],
    ),
  };
}

/** Moves an end of a clip by seconds of the film. */
export function trimClip(
  clip: Clip,
  side: 'end' | 'start',
  delta: number,
  duration: number,
): Clip {
  const lengthMin = CLIP_LENGTH_MIN * clip.speed;
  const move = delta * clip.speed;

  // A picture has no beginning to find again
  if (side === 'start' && duration !== Infinity) {
    return {
      ...clip,
      start: clamp(clip.start + move, 0, clip.end - lengthMin),
    };
  }
  return {
    ...clip,
    end: clamp(
      clip.end + (side === 'end' ? move : -move),
      clip.start + lengthMin,
      duration,
    ),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The first clip has nothing to fade from. */
function cutFirst(clips: Clip[]): Clip[] {
  return clips.map((clip, index) =>
    index === 0 && clip.fade > 0 ? { ...clip, fade: 0 } : clip,
  );
}
