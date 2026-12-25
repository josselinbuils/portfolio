import { type ScreenPage } from '../../../types/ScreenPage';

type Drawing = {
  /** Number of characters sent by the line. */
  length: number;
  /** Number of characters sent before. */
  start: number;
};

/** The line sends the page character by character, from its top to its bottom. */
export function getDrawingOrder({
  buttons,
  picture,
  texts,
}: ScreenPage): Map<object, Drawing> {
  const items = [
    ...texts.map((item) => ({ item, length: item.width ?? item.text.length })),
    ...buttons.map((item) => ({ item, length: item.width * item.height })),
    ...(picture
      ? [{ item: picture, length: picture.columns * picture.rows }]
      : []),
  ].toSorted((a, b) => a.item.y - b.item.y || a.item.x - b.item.x);
  let start = 0;

  return new Map(
    items.map(({ item, length }) => {
      const drawing = { length: Math.max(1, length), start };

      start += drawing.length;
      return [item, drawing];
    }),
  );
}
