import { type Size } from '@/platform/interfaces/Size';

import { ZOOM_LEVELS } from '../constants';
import { type Position } from '../utils/getPositionInCanvas';

const VISIBLE_PART_PX = 40;

/** The offset goes from the center of the viewport to the one of the image, in screen pixels. */
export type View = { x: number; y: number; zoom: number };

/** Keeps a part of the image in the viewport. */
export function boundView(
  { x, y, zoom }: View,
  image: Size,
  viewport: Size,
): View {
  const maxX = (viewport.width + image.width * zoom) / 2 - VISIBLE_PART_PX;
  const maxY = (viewport.height + image.height * zoom) / 2 - VISIBLE_PART_PX;

  return {
    x: Math.min(Math.max(x, -maxX), maxX),
    y: Math.min(Math.max(y, -maxY), maxY),
    zoom,
  };
}

/** Goes from the center of the viewport, as the points and the offset of a view. */
export function toViewPoint(
  viewport: HTMLElement,
  { x, y }: Position,
): Position {
  const { height, left, top, width } = viewport.getBoundingClientRect();

  return { x: x - left - width / 2, y: y - top - height / 2 };
}

/** Zooms around a point that stays in place, given from the center of the viewport. */
export function zoomView(
  { x, y, zoom }: View,
  newZoom: number,
  point = { x: 0, y: 0 },
): View {
  const boundedZoom = Math.min(
    Math.max(newZoom, ZOOM_LEVELS[0]),
    ZOOM_LEVELS[ZOOM_LEVELS.length - 1],
  );
  const ratio = boundedZoom / zoom;

  return {
    x: point.x - (point.x - x) * ratio,
    y: point.y - (point.y - y) * ratio,
    zoom: boundedZoom,
  };
}
