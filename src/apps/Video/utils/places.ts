import { type Clip, type Film } from '../types/Film';

/** Where a clip is in the film, in seconds. */
export type Place = {
  clip: Clip;
  end: number;
  /** As in the clip, unless it or the previous one is too short. */
  fade: number;
  from: number;
};

/** Whether both play without any jump, as the parts of a clip that was split. */
export function continuesPlace(next: Place, place: Place | undefined): boolean {
  return (
    place !== undefined &&
    next.fade === 0 &&
    next.clip.mediaId === place.clip.mediaId &&
    next.clip.speed === place.clip.speed &&
    next.clip.start === place.clip.end
  );
}

export function getClipLength({ end, speed, start }: Clip): number {
  return (end - start) / speed;
}

export function getFilmLength({ clips }: Pick<Film, 'clips'>): number {
  return getPlaces(clips).at(-1)?.end ?? 0;
}

/** A fade makes a clip start over the end of the previous one. */
export function getPlaces(clips: Clip[]): Place[] {
  const places: Place[] = [];

  for (const clip of clips) {
    const length = getClipLength(clip);
    const previous = places.at(-1);
    const fade = previous
      ? Math.min(clip.fade, length / 2, (previous.end - previous.from) / 2)
      : 0;
    const from = (previous?.end ?? 0) - fade;

    places.push({ clip, end: from + length, fade, from });
  }
  return places;
}

/** The last one is above the other, if there are two. */
export function getPlacesAt(places: Place[], time: number): Place[] {
  return places.filter(({ end, from }) => time >= from && time < end);
}

/** In the media of the clip. */
export function getSourceTime({ clip, from }: Place, time: number): number {
  return Math.min(
    Math.max(clip.start + (time - from) * clip.speed, clip.start),
    clip.end,
  );
}
