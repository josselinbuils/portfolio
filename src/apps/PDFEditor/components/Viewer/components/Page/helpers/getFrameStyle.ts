import { type Box, type Frame } from '../../../../../types/Geometry';

/** For what is over the page, where a pixel is a point. */
export function getFrameStyle(frame: Box | Frame) {
  return {
    height: frame.height,
    left: frame.x,
    top: frame.y,
    transform: 'angle' in frame ? `rotate(${frame.angle}deg)` : undefined,
    width: frame.width,
  };
}
