import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { add, dot, getPlaneAxes, subtract } from '../../../utils/plane';
import { getPoint, type PrintMesh } from './getPrintMesh';

/** In millimetres. What is lower lies on the bed. */
const BED_HEIGHT = 0.05;
/** Directions a bridge is looked for in, over half a turn. */
const DIRECTION_COUNT = 36;
/** Of the normal, at 45°. A slope of exactly 45° holds by itself. */
const MAX_COSINE = -Math.SQRT1_2 - 1e-3;
/** The plastic is stretched between two walls up to this distance, in millimetres. */
const MAX_BRIDGE = 10;
/** In square millimetres. */
const MIN_AREA = 1;
/** A rim that sticks out by less, in millimetres, holds by itself. */
const MAX_RIM = 1;

/** Triangles that hang in the air side by side. The area is the one seen from above. */
export type Overhang = { area: number; triangles: number[] };

type Edge = { from: Point3; isHeld: boolean; length: number; to: Point3 };

/** Finds what needs supports. The small bridges and the thin rims are left out. */
export function findOverhangs(mesh: PrintMesh, bed: Plane): Overhang[] {
  const { areas, corners, neighbors, normals } = mesh;
  const { normal: up } = bed;
  const level = dot(bed.origin, up);
  const getHeight = (corner: number) =>
    dot(getPoint(corners, corner), up) - level;
  const isHanging = Uint8Array.from(areas, (_, triangle) =>
    Number(
      dot(getPoint(normals, triangle), up) < MAX_COSINE &&
        [0, 1, 2].some(
          (corner) => getHeight(3 * triangle + corner) > BED_HEIGHT,
        ),
    ),
  );
  const isSeen = new Uint8Array(areas.length);
  const overhangs: Overhang[] = [];

  for (let start = 0; start < areas.length; start++) {
    if (!isHanging[start] || isSeen[start]) {
      continue;
    }
    const triangles = [start];
    const edges: Edge[] = [];
    let area = 0;
    let slopedArea = 0;
    isSeen[start] = 1;

    // The list grows with the neighbors
    for (const triangle of triangles) {
      area -= areas[triangle] * dot(getPoint(normals, triangle), up);
      slopedArea += areas[triangle];

      for (let edge = 3 * triangle; edge < 3 * triangle + 3; edge++) {
        const neighbor = neighbors[edge];

        if (neighbor >= 0 && isHanging[neighbor]) {
          if (!isSeen[neighbor]) {
            isSeen[neighbor] = 1;
            triangles.push(neighbor);
          }
          continue;
        }
        const end = edge % 3 === 2 ? edge - 2 : edge + 1;
        const from = getPoint(corners, edge);
        const to = getPoint(corners, end);
        // What goes down from there, or lies on the bed, holds it
        const isHeld =
          neighbor >= 0 &&
          (getHeight(3 * neighbor) +
            getHeight(3 * neighbor + 1) +
            getHeight(3 * neighbor + 2)) /
            3 <=
            (getHeight(edge) + getHeight(end)) / 2 + 1e-3;

        edges.push({
          from,
          isHeld,
          length: Math.hypot(...subtract(to, from)),
          to,
        });
      }
    }
    if (area > MIN_AREA && !isRim(edges, slopedArea) && !isBridge(edges, up)) {
      overhangs.push({ area, triangles });
    }
  }
  return overhangs.sort((a, b) => b.area - a.area);
}

/** Narrow in a direction, in which most of the lines of plastic go from a wall to another. */
function isBridge(edges: Edge[], up: Point3): boolean {
  const { x, y } = getPlaneAxes({ normal: up });

  const getDirection = (angle: number) =>
    add(add([0, 0, 0], x, Math.cos(angle)), y, Math.sin(angle));

  const getLength = (direction: Point3) => {
    let min = Infinity;
    let max = -Infinity;

    // The edges go around, so each point starts one
    for (const { from } of edges) {
      const position = dot(from, direction);
      min = Math.min(min, position);
      max = Math.max(max, position);
    }
    return max - min;
  };

  for (let step = 0; step < DIRECTION_COUNT; step++) {
    const angle = (step * Math.PI) / DIRECTION_COUNT;

    if (getLength(getDirection(angle)) > MAX_BRIDGE) {
      continue;
    }
    const side = getDirection(angle + Math.PI / 2);
    // Of the lines that end in the air, like around the hole of a screw
    const looseWidth = edges.reduce(
      (sum, { from, isHeld, to }) =>
        isHeld ? sum : sum + Math.abs(dot(subtract(to, from), side)),
      0,
    );
    if (looseWidth <= getLength(side) / 2) {
      return true;
    }
  }
  return false;
}

/** Narrow, and held along one of its sides. */
function isRim(edges: Edge[], area: number): boolean {
  const getLength = (items: Edge[]) =>
    items.reduce((sum, { length }) => sum + length, 0);
  const length = getLength(edges);

  return (
    (2 * area) / length <= MAX_RIM &&
    getLength(edges.filter(({ isHeld }) => isHeld)) >= length / 3
  );
}
