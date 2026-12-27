import { type Box } from '../../../types/Geometry';
import {
  getFrameCorners,
  getPointsBox,
  invert,
  type Matrix,
  transformPoint,
} from '../../core/geometry';
import { type Rectangle } from './readAnnotationBox';

/** The place in the space of the page of what is in the box once shown. */
export function getRectangle(
  matrix: Matrix,
  box: Box,
  isUpright = false,
): Rectangle {
  const toPage = invert(matrix);

  if (isUpright) {
    const { x, y } = transformPoint(toPage, box);
    const scale = Math.hypot(matrix[0], matrix[1]);

    return [x, y, x + box.width / scale, y - box.height / scale];
  }
  const { height, width, x, y } = getPointsBox(
    getFrameCorners({ ...box, angle: 0 }).map((corner) =>
      transformPoint(toPage, corner),
    ),
  );
  return [x, y + height, x + width, y];
}
