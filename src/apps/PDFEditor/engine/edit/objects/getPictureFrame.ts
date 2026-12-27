import { type Frame } from '../../../types/Geometry';
import { getPointsBox, type Matrix, transformPoint } from '../../core/geometry';

const QUARTER_TURN = 90;

/**
 * The frame of a picture, that a matrix draws in the square from 0, 0 to 1, 1.
 * A picture can be mirrored or on its side: its frame is the one that is the
 * least turned.
 */
export function getPictureFrame(matrix: Matrix): Frame {
  const [a, b] = matrix;
  const degrees = (Math.atan2(b, a) * 180) / Math.PI;
  const angle = degrees - Math.round(degrees / QUARTER_TURN) * QUARTER_TURN;
  const cos = Math.cos((angle * Math.PI) / 180);
  const sin = Math.sin((angle * Math.PI) / 180);
  const { height, width, x, y } = getPointsBox(
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ].map((corner) =>
      transformPoint(
        [cos, -sin, sin, cos, 0, 0],
        transformPoint(matrix, corner),
      ),
    ),
  );

  return {
    angle,
    height,
    width,
    ...transformPoint([cos, sin, -sin, cos, 0, 0], { x, y }),
  };
}
