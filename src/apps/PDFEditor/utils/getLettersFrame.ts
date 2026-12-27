import { type Frame } from '../types/Geometry';
import { type TextLine } from '../types/Text';

/** Frame of some letters of a line, both ends included, whatever their order. */
export function getLettersFrame(
  { angle, height, letters, x, y }: TextLine,
  first: number,
  last: number,
): Frame {
  const range = letters.slice(first, last + 1);
  const start = Math.min(...range.map((letter) => letter.start));
  const end = Math.max(...range.map((letter) => letter.end));
  const radians = (angle * Math.PI) / 180;

  return {
    angle,
    height,
    width: end - start,
    x: x + start * Math.cos(radians),
    y: y + start * Math.sin(radians),
  };
}
