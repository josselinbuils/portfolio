import { type Film, type Music } from '../types/Film';
import { getFilmLength, type Place } from './places';

/** From 0 to 1, at a time of the film. */
export function getClipVolume(
  { clip, end, fade, from }: Place,
  next: Place | undefined,
  time: number,
): number {
  const fadeOut = next?.fade ?? 0;

  return (
    (clip.volume / 100) *
    Math.min(getPart(time - from, fade), getPart(end - time, fadeOut))
  );
}

/** From 0 to 1, at a time of the film. `duration` is the one of the music. */
export function getMusicVolume(
  { fadeIn, fadeOut, volume }: Music,
  film: Pick<Film, 'clips'>,
  duration: number,
  time: number,
): number {
  const end = Math.min(getFilmLength(film), duration);

  return (
    (volume / 100) *
    Math.min(getPart(time, fadeIn), getPart(end - time, fadeOut))
  );
}

function getPart(time: number, length: number): number {
  return length > 0
    ? Math.min(Math.max(time / length, 0), 1)
    : Number(time >= 0);
}
