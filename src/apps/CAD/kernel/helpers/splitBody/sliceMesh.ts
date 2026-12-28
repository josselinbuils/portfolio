import { type Point2, type Point3 } from '../../../types/Feature';
import { type BodyMesh, type Plane } from '../../../types/Model';
import { add, dot, subtract, worldToPlane } from '../../../utils/plane';

/** What the slices are away from a cut, which may go along a face. */
export const SLICE_GAP = 0.01;

/** Part of the outline of a slice, with the body on its left. */
export type SliceLine = {
  end: Point2;
  /** Whether it is around the body, when it is known. */
  isOuter?: boolean;
  start: Point2;
};

/** Cuts a mesh at some height above a plane. */
export function sliceMesh(
  { triangles, vertices }: Pick<BodyMesh, 'triangles' | 'vertices'>,
  plane: Plane,
  height: number,
): SliceLine[] {
  const lines: SliceLine[] = [];

  for (let index = 0; index < triangles.length; index += 3) {
    const corners = [0, 1, 2].map((corner): Point3 => {
      const vertex = 3 * triangles[index + corner];
      return [vertices[vertex], vertices[vertex + 1], vertices[vertex + 2]];
    });
    const heights = corners.map(
      (corner) => dot(subtract(corner, plane.origin), plane.normal) - height,
    );
    /** Where the outline of the triangle goes through the plane. */
    const getCrossing = (isLeaving: boolean) => {
      const from = [0, 1, 2].find(
        (corner) =>
          heights[corner] > 0 === isLeaving &&
          heights[(corner + 1) % 3] > 0 !== isLeaving,
      );
      if (from === undefined) {
        return;
      }
      const to = (from + 1) % 3;
      const position = heights[from] / (heights[from] - heights[to]);

      return worldToPlane(
        plane,
        add(corners[from], subtract(corners[to], corners[from]), position),
      );
    };
    const [start, end] = [true, false].map(getCrossing);

    if (start && end) {
      lines.push({ end, start });
    }
  }
  return lines;
}
