import { type Box } from '../../types/Geometry';

/** Moves and resizes a box as what takes an upright box to another one. */
export function transformBox(box: Box, from: Box, to: Box): Box {
  // A flat box keeps its size, as a horizontal line does
  const scaleX = from.width > 0 ? to.width / from.width : 1;
  const scaleY = from.height > 0 ? to.height / from.height : 1;

  return {
    height: box.height * scaleY,
    width: box.width * scaleX,
    x: to.x + (box.x - from.x) * scaleX,
    y: to.y + (box.y - from.y) * scaleY,
  };
}
