/** Upright rectangle, in points from the top left corner of the page as it is shown. */
export type Box = Point & {
  height: number;
  width: number;
};

/**
 * Rectangle turned around its own top left corner, at `x` and `y`, by `angle`
 * degrees clockwise on screen: `transform: rotate(angle)` with
 * `transform-origin: 0 0`.
 */
export type Frame = Box & { angle: number };

/** In points from the top left corner of the page as it is shown. */
export type Point = {
  x: number;
  y: number;
};
