import { describe, expect, it } from 'vitest';

import { type Clip } from '../types/Film';
import { getFilmLength, getPlaces, getPlacesAt, getSourceTime } from './places';

describe('places', () => {
  const clip = (id: number, more: Partial<Clip> = {}): Clip => ({
    end: 4,
    fade: 0,
    id,
    mediaId: 'a',
    speed: 1,
    start: 1,
    volume: 100,
    x: 0.5,
    y: 0.5,
    zoom: 1,
    ...more,
  });
  const show = (clips: Clip[]) =>
    getPlaces(clips).map(({ end, from }) => [from, end]);

  it('puts the clips one after the other', () => {
    expect(show([clip(1), clip(2, { speed: 0.5 }), clip(3)])).toEqual([
      [0, 3],
      [3, 9],
      [9, 12],
    ]);
  });

  it('starts a clip that fades over the end of the previous one', () => {
    const clips = [clip(1, { fade: 1 }), clip(2, { fade: 1 })];

    expect(show(clips)).toEqual([
      [0, 3],
      [2, 5],
    ]);
    expect(getFilmLength({ clips })).toBe(5);
    expect(
      getPlacesAt(getPlaces(clips), 2.5).map((place) => place.clip.id),
    ).toEqual([1, 2]);
  });

  it('shortens the fades of the short clips', () => {
    expect(show([clip(1), clip(2, { end: 2, fade: 2 })])).toEqual([
      [0, 3],
      [2.5, 3.5],
    ]);
  });

  it('gives the time in the media', () => {
    const [, place] = getPlaces([clip(1), clip(2, { speed: 2 })]);

    expect(getSourceTime(place, 3.5)).toBe(2);
    expect(getSourceTime(place, 99)).toBe(4);
    expect(getSourceTime(place, 0)).toBe(1);
  });
});
