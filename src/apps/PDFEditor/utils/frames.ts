import { getFrameBox } from '../engine/core/geometry';
import { type Box, type Frame, type Point } from '../types/Geometry';

/** Distance to a frame, 0 inside it. */
export function getDistance(frame: Frame, point: Point): number {
  const { x, y } = toFramePoint(frame, point);

  return Math.hypot(
    Math.max(-x, x - frame.width, 0),
    Math.max(-y, y - frame.height, 0),
  );
}

/** The frame itself if there is only one, otherwise the upright one around all of them. */
export function mergeFrames(frames: Frame[]): Frame {
  if (frames.length === 1) {
    return frames[0];
  }
  const boxes = frames.map(getFrameBox);
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));

  return {
    angle: 0,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    x,
    y,
  };
}

/** The upright box between two opposite corners. */
export function toBox(from: Point, to: Point): Box {
  return {
    height: Math.abs(to.y - from.y),
    width: Math.abs(to.x - from.x),
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
  };
}

export function toFrame(box: Box): Frame {
  return { ...box, angle: 0 };
}

/** Distances to the top left corner of a frame, along its own sides. */
export function toFramePoint({ angle, x, y }: Frame, point: Point): Point {
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);
  const dx = point.x - x;
  const dy = point.y - y;

  return { x: dx * cos + dy * sin, y: dy * cos - dx * sin };
}

/** The place on the page of a point given along the sides of a frame. */
export function toPagePoint({ angle, x, y }: Frame, point: Point): Point {
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);

  return {
    x: x + point.x * cos - point.y * sin,
    y: y + point.x * sin + point.y * cos,
  };
}
