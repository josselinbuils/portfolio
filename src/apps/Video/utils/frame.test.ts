import { describe, expect, it } from 'vitest';

import {
  getClosestRatio,
  getFrameSize,
  getFraming,
  getZoomMin,
  moveFraming,
} from './frame';

describe('frame', () => {
  const frame = { height: 900, width: 1600 };
  const upright = { height: 1600, width: 900 };
  const middle = { x: 0.5, y: 0.5, zoom: 1 };

  it('gives even sizes to the films', () => {
    expect(getFrameSize('16:9', 720)).toEqual({ height: 720, width: 1280 });
    expect(getFrameSize('9:16', 1080)).toEqual({ height: 1920, width: 1080 });
    expect(getFrameSize('1:1', 2160)).toEqual({ height: 2160, width: 2160 });
  });

  it('finds the ratio of a video', () => {
    expect(getClosestRatio({ height: 1080, width: 1920 })).toBe('16:9');
    expect(getClosestRatio({ height: 480, width: 640 })).toBe('16:9');
    expect(getClosestRatio(upright)).toBe('9:16');
    expect(getClosestRatio({ height: 1000, width: 1080 })).toBe('1:1');
  });

  it('fills the frame', () => {
    const { from, to } = getFraming(middle, upright, frame);

    expect(to).toEqual({ height: 900, width: 1600, x: 0, y: 0 });
    expect(from).toEqual({
      height: 506.25,
      width: 900,
      x: 0,
      y: (1600 - 506.25) / 2,
    });
  });

  it('stays in the picture', () => {
    expect(getFraming({ x: 0, y: 1, zoom: 2 }, frame, frame).from).toEqual({
      height: 450,
      width: 800,
      x: 0,
      y: 450,
    });
  });

  it('shows the whole picture at the smallest zoom', () => {
    const zoom = getZoomMin(upright, frame);
    const { from, to } = getFraming({ ...middle, zoom }, upright, frame);

    expect(from).toEqual({ height: 1600, width: 900, x: 0, y: 0 });
    expect(to.height).toBeCloseTo(900);
    expect(to.width).toBeCloseTo(506.25);
    expect(to.x).toBeCloseTo((1600 - 506.25) / 2);
  });

  it('follows the pointer that drags the picture', () => {
    const move = (x: number, y: number) =>
      moveFraming({ x: 0, y: 0.5, zoom: 2 }, frame, frame, { x, y });

    expect(move(-0.5, 0.2)).toEqual({ x: 0.5, y: 0.4 });
    expect(move(-9, 9)).toEqual({ x: 0.75, y: 0.25 });
  });
});
