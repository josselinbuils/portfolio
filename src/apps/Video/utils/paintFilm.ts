import { type Size } from '@/platform/interfaces/Size';

import { type Film, type FilmText, type TextSize } from '../types/Film';
import { getFraming } from './frame';
import { getPlaces, getPlacesAt, type Place } from './places';

export type Picture = Size & { image: CanvasImageSource };

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const LINE_HEIGHT = 1.1;
/** Part of the frame that a line of text can fill. */
const LINE_WIDTH_MAX = 0.9;
const TEXT_FADE_S = 0.3;
const TEXT_FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
/** Parts of the height of a landscape film. */
const TEXT_SIZES: Record<TextSize, number> = { L: 0.115, M: 0.08, S: 0.055 };

/** The text drawn at a point of the canvas, from 0 to 1. */
export function findTextAt(
  context: Context,
  { texts }: Film,
  time: number,
  point: { x: number; y: number },
): FilmText | undefined {
  const { height, width } = context.canvas;

  return texts
    .filter(({ at, length }) => time >= at && time <= at + length)
    .findLast((text) => {
      const fontSize = setFont(context, text);
      const lines = getLines(context, text.text);
      const widths = lines.map((line) => context.measureText(line).width);

      return (
        Math.abs(point.x - text.x) * width <
          Math.max(...widths, fontSize) / 2 + fontSize / 4 &&
        Math.abs(point.y - text.y) * height <
          (lines.length * fontSize * LINE_HEIGHT) / 2 + fontSize / 4
      );
    });
}

/** Draws the film at a time on a whole canvas, the same on the screen and in the file. */
export function paintFilm(
  context: Context,
  film: Film,
  time: number,
  /** Nothing is drawn for a clip whose picture is not ready. */
  getPicture: (place: Place) => Picture | undefined,
): void {
  const { height, width } = context.canvas;

  context.globalAlpha = 1;
  context.fillStyle = '#000';
  context.fillRect(0, 0, width, height);

  for (const place of getPlacesAt(getPlaces(film.clips), time)) {
    const picture = getPicture(place);

    if (picture) {
      const { from, to } = getFraming(place.clip, picture, context.canvas);

      context.globalAlpha =
        place.fade > 0 ? Math.min((time - place.from) / place.fade, 1) : 1;
      context.drawImage(
        picture.image,
        from.x,
        from.y,
        from.width,
        from.height,
        to.x,
        to.y,
        to.width,
        to.height,
      );
    }
  }
  for (const text of film.texts) {
    context.globalAlpha = Math.min(
      Math.max(
        Math.min(time - text.at, text.at + text.length - time) / TEXT_FADE_S,
        0,
      ),
      1,
    );

    if (context.globalAlpha > 0) {
      paintText(context, text);
    }
  }
  context.globalAlpha = 1;
}

/** Cut between the words, unless a line break is typed. */
function getLines(context: Context, text: string): string[] {
  const widthMax = context.canvas.width * LINE_WIDTH_MAX;

  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = [];

    for (const word of paragraph.split(' ')) {
      const line = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;

      if (lines.length > 0 && context.measureText(line).width < widthMax) {
        lines[lines.length - 1] = line;
      } else {
        lines.push(word);
      }
    }
    return lines;
  });
}

function paintText(context: Context, filmText: FilmText): void {
  const { text, x, y } = filmText;
  const { height, width } = context.canvas;
  const fontSize = setFont(context, filmText);

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowBlur = fontSize * 0.35;
  context.shadowColor = 'rgb(0 0 0 / 55%)';
  context.fillStyle = '#fff';

  const lines = getLines(context, text);

  lines.forEach((line, index) =>
    context.fillText(
      line,
      x * width,
      y * height + (index - (lines.length - 1) / 2) * fontSize * LINE_HEIGHT,
    ),
  );
  context.shadowBlur = 0;
}

/** Returns the size of the letters, in pixels. */
function setFont(context: Context, { size }: FilmText): number {
  const { height, width } = context.canvas;
  const fontSize = TEXT_SIZES[size] * Math.min(width, height * 1.2);

  context.font = `650 ${fontSize}px ${TEXT_FONT}`;
  return fontSize;
}
