import { type Size } from '@/platform/interfaces/Size';

/** A part of a picture, in its units. */
export type Area = Size & { x: number; y: number };

export type View = { left: number; scale: number; top: number };

/** The pictures of the garage, in the units of everything that is placed on them. */
export const PICTURE: Size = { height: 1280, width: 2000 };
/** What is always seen of them when they fill the window. */
export const SAFE_AREA: Area = { height: 770, width: 1280, x: 360, y: 255 };

/**
 * Shows an area as large as possible, without anything empty above or below the
 * picture. The bottom can be covered: the area is then above it.
 */
export function getView(
  { height, width }: Size,
  area: Area,
  coveredHeight = 0,
): View {
  const scale = Math.max(
    height / PICTURE.height,
    Math.min((height - coveredHeight) / area.height, width / area.width),
  );

  return {
    left: place(
      width,
      PICTURE.width * scale,
      (area.x + area.width / 2) * scale,
    ),
    scale,
    top: place(
      height,
      PICTURE.height * scale,
      (area.y + area.height / 2) * scale + coveredHeight / 2,
    ),
  };
}

function place(available: number, length: number, center: number): number {
  return length <= available
    ? (available - length) / 2
    : Math.min(Math.max(available / 2 - center, available - length), 0);
}
