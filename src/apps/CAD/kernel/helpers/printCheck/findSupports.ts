import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import {
  add,
  dot,
  getPlaneAxes,
  subtract,
  worldToPlane,
} from '../../../utils/plane';
import { type Overhang } from './findOverhangs';
import { getPoint, type PrintMesh } from './getPrintMesh';

const MAX_COUNT = 1000;
/** In millimetres. */
const MIN_LENGTH = 0.2;
const MIN_SPACING = 4;

/** Lines that go down on a grid from what hangs in the air, to the body or to the bed. */
export function findSupports(
  { corners, tree }: PrintMesh,
  bed: Plane,
  overhangs: Overhang[],
): Float32Array {
  const down = add([0, 0, 0], bed.normal, -1);
  const { x, y } = getPlaneAxes(bed);
  const area = overhangs.reduce((sum, overhang) => sum + overhang.area, 0);
  const spacing = Math.max(MIN_SPACING, Math.sqrt(area / MAX_COUNT));
  const lines: number[] = [];

  for (const triangle of overhangs.flatMap(({ triangles }) => triangles)) {
    const points = [0, 1, 2].map((corner) =>
      getPoint(corners, 3 * triangle + corner),
    );
    const [a, b, c] = points.map((point) => worldToPlane(bed, point));
    const heights = points.map((point) =>
      dot(subtract(point, bed.origin), bed.normal),
    );
    const ranges = [0, 1].map((axis) =>
      [Math.min, Math.max].map((getLimit) =>
        getLimit(a[axis], b[axis], c[axis]),
      ),
    );
    const determinant =
      (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);

    for (
      let column = Math.ceil(ranges[0][0] / spacing);
      column * spacing < ranges[0][1];
      column++
    ) {
      for (
        let row = Math.ceil(ranges[1][0] / spacing);
        row * spacing < ranges[1][1];
        row++
      ) {
        const px = column * spacing - a[0];
        const py = row * spacing - a[1];
        const u = (px * (c[1] - a[1]) - (c[0] - a[0]) * py) / determinant;
        const v = ((b[0] - a[0]) * py - px * (b[1] - a[1])) / determinant;

        if (u < 0 || v < 0 || u + v >= 1) {
          continue;
        }
        const height =
          heights[0] +
          u * (heights[1] - heights[0]) +
          v * (heights[2] - heights[0]);
        const top: Point3 = add(
          add(add(bed.origin, x, column * spacing), y, row * spacing),
          bed.normal,
          height,
        );
        const hit = tree.castRay(add(top, down, 1e-3), down);
        const length = Math.min(hit ? hit.distance + 1e-3 : height, height);

        if (length > MIN_LENGTH) {
          lines.push(...top, ...add(top, down, length));
        }
      }
    }
  }
  return new Float32Array(lines);
}
