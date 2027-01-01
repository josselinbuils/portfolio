import { describe, expect, it } from 'vitest';

import { type Film } from '../types/Film';
import { type Media } from '../types/Media';
import {
  addClips,
  addText,
  canDelete,
  changeClip,
  deleteSelected,
  getSplitPlace,
  moveClip,
  splitClip,
  trimClip,
} from './editFilm';
import { getFilmLength } from './places';

describe('editFilm', () => {
  const medias = [
    { duration: 10, id: 'a' },
    { duration: Infinity, id: 'b' },
    { duration: 6, id: 'c' },
  ] as Media[];
  const film = addClips(
    { clips: [], name: 'Film', ratio: '16:9', texts: [] },
    medias,
    undefined,
  );
  const show = ({ clips }: Film) =>
    clips.map(({ end, id, start }) => [id, start, end]);

  it('adds clips at the end, or after another one', () => {
    expect(show(film)).toEqual([
      [1, 0, 10],
      [2, 0, 4],
      [3, 0, 6],
    ]);
    expect(show(addClips(film, medias.slice(2), 1))).toEqual([
      [1, 0, 10],
      [4, 0, 6],
      [2, 0, 4],
      [3, 0, 6],
    ]);
  });

  it('keeps a new text in the film', () => {
    expect(addText(film, 20).texts).toMatchObject([
      { at: 17.5, id: 4, length: 2.5 },
    ]);
  });

  it('splits a clip, whatever its speed', () => {
    const fast = changeClip(film, 1, { fade: 0.7, speed: 2 });
    const split = splitClip(fast, getSplitPlace(fast, 2)!, 2);

    expect(show(split)).toEqual([
      [1, 0, 4],
      [4, 4, 10],
      [2, 0, 4],
      [3, 0, 6],
    ]);
    expect(split.clips[1].fade).toBe(0);
    expect(getFilmLength(split)).toBe(getFilmLength(fast));
  });

  it('does not split next to the end of a clip', () => {
    expect(getSplitPlace(film, 0.1)).toBeUndefined();
    expect(getSplitPlace(film, 9.9)).toBeUndefined();
    expect(getSplitPlace(film, 10.5)?.clip.id).toBe(2);
  });

  it('never lets the first clip fade', () => {
    const faded = changeClip(film, 2, { fade: 0.7 });
    const moved = moveClip(faded, 2, 0);

    expect(moved.clips.map(({ id }) => id)).toEqual([2, 1, 3]);
    expect(moved.clips[0].fade).toBe(0);
    expect(deleteSelected(faded, { id: 1, kind: 'clip' }).clips[0].fade).toBe(
      0,
    );
  });

  it('keeps one clip', () => {
    const selection = { id: 1, kind: 'clip' } as const;

    expect(canDelete(film, selection)).toBe(true);
    expect(canDelete(film, undefined)).toBe(false);
    expect(canDelete({ ...film, clips: [film.clips[0]] }, selection)).toBe(
      false,
    );
  });

  it('trims within the media', () => {
    const [clip, picture] = film.clips;
    const slow = { ...clip, speed: 0.5 };

    expect(trimClip(slow, 'start', 4, 10).start).toBe(2);
    expect(trimClip(slow, 'start', -4, 10).start).toBe(0);
    expect(trimClip(slow, 'end', -99, 10).end).toBe(0.15);
    expect(trimClip(slow, 'end', 99, 10).end).toBe(10);
    expect(trimClip(picture, 'start', -3, Infinity)).toMatchObject({
      end: 7,
      start: 0,
    });
  });
});
