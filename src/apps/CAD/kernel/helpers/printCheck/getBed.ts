import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { add, getPlaneAxes } from '../../../utils/plane';

/**
 * Puts a body on the side that a direction points to. The origin of the bed is
 * under the middle of the body.
 */
export function getBed(
  vertices: ArrayLike<number>,
  down: Point3,
): { bed: Plane; size: Point3 } {
  const normal = add([0, 0, 0], down, -1);
  const { x, y } = getPlaneAxes({ normal });
  const axes = [x, y, normal];
  const bounds = axes.map(([dx, dy, dz]) => {
    let min = Infinity;
    let max = -Infinity;

    for (let index = 0; index < vertices.length; index += 3) {
      const position =
        vertices[index] * dx +
        vertices[index + 1] * dy +
        vertices[index + 2] * dz;
      min = Math.min(min, position);
      max = Math.max(max, position);
    }
    return { max, min };
  });
  const [middleX, middleY] = bounds.map(({ max, min }) => (min + max) / 2);

  return {
    bed: {
      normal,
      origin: add(
        add(add([0, 0, 0], x, middleX), y, middleY),
        normal,
        bounds[2].min,
      ),
    },
    size: bounds.map(({ max, min }) => max - min) as Point3,
  };
}
