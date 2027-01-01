import { type Size } from '@/platform/interfaces/Size';

import { type Clip, type Ratio } from '../types/Film';

/** Of the shortest side of the film, in pixels. */
export type Definition = 720 | 1080 | 2160;

const PROPORTIONS: Record<Ratio, Size> = {
  '1:1': { height: 1, width: 1 },
  '9:16': { height: 16 / 9, width: 1 },
  '16:9': { height: 1, width: 16 / 9 },
};

/** Part of a picture that is shown, and where it is in the frame. */
export type Framing = { from: Rectangle; to: Rectangle };

type Rectangle = { height: number; width: number; x: number; y: number };

export function getClosestRatio({ height, width }: Size): Ratio {
  const ratio = width / height;
  return ratio > 4 / 3 - 0.01 ? '16:9' : ratio < 3 / 4 + 0.01 ? '9:16' : '1:1';
}

export function getFrameSize(ratio: Ratio, definition: Definition): Size {
  const { height, width } = PROPORTIONS[ratio];

  return {
    height: Math.round(height * definition),
    width: Math.round(width * definition),
  };
}

/** The picture never leaves an empty side that it could fill. */
export function getFraming(
  { x, y, zoom }: Pick<Clip, 'x' | 'y' | 'zoom'>,
  picture: Size,
  frame: Size,
): Framing {
  const scale =
    Math.max(frame.width / picture.width, frame.height / picture.height) * zoom;
  const horizontal = frameSide(x, picture.width, frame.width, scale);
  const vertical = frameSide(y, picture.height, frame.height, scale);

  return {
    from: {
      height: vertical.fromSize,
      width: horizontal.fromSize,
      x: horizontal.from,
      y: vertical.from,
    },
    to: {
      height: vertical.toSize,
      width: horizontal.toSize,
      x: horizontal.to,
      y: vertical.to,
    },
  };
}

/** The one that shows the whole picture. */
export function getZoomMin(picture: Size, frame: Size): number {
  const horizontal = frame.width / picture.width;
  const vertical = frame.height / picture.height;

  return Math.min(horizontal, vertical) / Math.max(horizontal, vertical);
}

/** The point shown in the middle once the picture is dragged, by parts of the frame. */
export function moveFraming(
  clip: Pick<Clip, 'x' | 'y' | 'zoom'>,
  picture: Size,
  frame: Size,
  delta: { x: number; y: number },
): Pick<Clip, 'x' | 'y'> {
  const { from, to } = getFraming(clip, picture, frame);
  const move = (
    start: number,
    size: number,
    pictureSize: number,
    frameRatio: number,
    part: number,
  ) =>
    clamp(
      (start + size / 2 - (part * size) / frameRatio) / pictureSize,
      size / 2 / pictureSize,
      1 - size / 2 / pictureSize,
    );

  return {
    x: move(from.x, from.width, picture.width, to.width / frame.width, delta.x),
    y: move(
      from.y,
      from.height,
      picture.height,
      to.height / frame.height,
      delta.y,
    ),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function frameSide(
  center: number,
  pictureSize: number,
  frameSize: number,
  scale: number,
) {
  const fromSize = Math.min(frameSize / scale, pictureSize);
  const toSize = fromSize * scale;

  return {
    from: clamp(center * pictureSize - fromSize / 2, 0, pictureSize - fromSize),
    fromSize,
    to: (frameSize - toSize) / 2,
    toSize,
  };
}
