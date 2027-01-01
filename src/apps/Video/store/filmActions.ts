import { commit, redo, undo } from '@/apps/shared/utils/history';

import { type Clip, type Film, type FilmText, type Music } from '../types/Film';
import { type Selection } from '../types/Selection';
import {
  addText as addTextTo,
  canDelete,
  changeClip,
  changeText,
  deleteSelected as deleteFrom,
  getNextId,
  getSplitPlace,
  splitClip,
} from '../utils/editFilm';
import { getFilmLength, getPlaces } from '../utils/places';
import { type VideoApp } from './VideoApp';

/** In seconds, so that going back twice reaches the clip before. */
const BACK_MARGIN = 0.3;
/** In seconds, for a text or a clip not to be at its very beginning. */
const SHOWN_AFTER = 0.4;

export function addText(app: VideoApp): void {
  const { history, time } = app.getState();
  const id = getNextId(history.present);

  edit(app, (film) => addTextTo(film, time));
  app.setState({ tool: 'text' });
  select(app, { id, kind: 'text' });
}

export function deleteSelected(app: VideoApp): void {
  const { history, selection } = app.getState();

  if (selection && canDelete(history.present, selection)) {
    edit(app, (film) => deleteFrom(film, selection));
    app.setState({ selection: undefined });
  }
}

/** The changes that follow each other with the same key are undone at once. */
export function edit(
  app: VideoApp,
  change: (film: Film) => Film,
  key?: string,
): void {
  app.setState(({ editKey, history, time }) => {
    const film = change(history.present);

    return {
      editKey: key,
      history:
        key !== undefined && key === editKey
          ? { ...history, present: film }
          : commit(history, film),
      time: Math.min(time, getFilmLength(film)),
    };
  });
}

/** Of the clip, text or music selected. */
export function editSelected(
  app: VideoApp,
  change: Partial<Clip> | Partial<FilmText> | Partial<Music>,
  key?: string,
): void {
  const { selection } = app.getState();

  edit(
    app,
    (film) =>
      selection?.kind === 'clip'
        ? changeClip(film, selection.id, change)
        : selection?.kind === 'text'
          ? changeText(film, selection.id, change as Partial<FilmText>)
          : { ...film, music: film.music && { ...film.music, ...change } },
    key,
  );
}

/** What follows is another change. */
export function endEdit({ setState }: VideoApp): void {
  setState({ editKey: undefined });
}

export function goToClip(app: VideoApp, direction: -1 | 1): void {
  const { history, time } = app.getState();
  const { present: film } = history;
  const starts = getPlaces(film.clips).map(({ from }) => from);

  seek(
    app,
    (direction === 1
      ? starts.find((start) => start > time + 0.01)
      : starts.findLast((start) => start < time - BACK_MARGIN)) ??
      (direction === 1 ? getFilmLength(film) : 0),
  );
}

export function moveInHistory(
  { setState }: VideoApp,
  direction: 'redo' | 'undo',
): void {
  setState(({ history: previous, selection, time }) => {
    const history = (direction === 'undo' ? undo : redo)(previous);
    const { clips, music, texts } = history.present;
    const isThere =
      selection?.kind === 'music'
        ? music !== undefined
        : [...clips, ...texts].some(({ id }) => id === selection?.id);

    return {
      editKey: undefined,
      history,
      selection: isThere ? selection : undefined,
      time: Math.min(time, getFilmLength(history.present)),
    };
  });
}

export function pause({ setState }: VideoApp): void {
  setState({ isPlaying: false });
}

/** In seconds of the film. */
export function seek({ getState, setState }: VideoApp, time: number): void {
  const duration = getFilmLength(getState().history.present);

  setState({ time: Math.min(Math.max(time, 0), duration) });
}

/** Shows what is selected if the film is somewhere else. */
export function select(app: VideoApp, selection: Selection | undefined): void {
  const { history, time } = app.getState();
  const { clips, texts } = history.present;

  app.setState({ selection });

  if (selection === undefined || selection.kind === 'music') {
    return;
  }
  const text = texts.find(({ id }) => id === selection.id);
  const place = getPlaces(clips).find(({ clip }) => clip.id === selection.id);
  const { end, from } = place ?? {
    end: text!.at + text!.length,
    from: text!.at,
  };

  if (time < from || time >= end || (text && time < from + SHOWN_AFTER)) {
    seek(app, from + Math.min(SHOWN_AFTER, (end - from) / 2));
  }
}

export function split(app: VideoApp): void {
  const { history, time } = app.getState();
  const place = getSplitPlace(history.present, time);

  if (place) {
    const id = getNextId(history.present);

    edit(app, (film) => splitClip(film, place, time));
    app.setState({ selection: { id, kind: 'clip' } });
  }
}

/** From the start once the film is over. */
export function togglePlaying({ getState, player, setState }: VideoApp): void {
  const { history, isPlaying, time } = getState();

  setState({
    isPlaying: !isPlaying,
    time:
      !isPlaying && time >= getFilmLength(history.present) - 0.05 ? 0 : time,
  });
  if (!isPlaying) {
    player.start();
  }
}
