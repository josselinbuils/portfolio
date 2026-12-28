import { type Point3 } from '../../../types/Feature';
import { type Plane } from '../../../types/Model';
import { dot, getPlaneAxes, subtract } from '../../../utils/plane';
import { getPoint, type PrintMesh } from './getPrintMesh';

/** In millimetres. What is lower lies on the bed. */
const BED_HEIGHT = 0.05;
/** Directions a bridge is looked for in, over half a turn. */
const DIRECTION_COUNT = 12;
/** Of the normal, at 45°. A slope of exactly 45° holds by itself. */
const MAX_COSINE = -Math.SQRT1_2 - 1e-3;
/** The plastic is stretched between two walls up to this distance, in millimetres. */
const MAX_BRIDGE = 10;
/** In square millimetres. */
const MIN_AREA = 1;
/** A rim that sticks out by less, in millimetres, holds by itself. */
const MAX_RIM = 2;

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

function getBounds(ranges: number[][]): [number, number] {
  let min = Infinity;
  let max = -Infinity;

  for (const [a, b] of ranges) {
    min = Math.min(min, a, b);
    max = Math.max(max, a, b);
  }
  return [min, max];
}

/** Narrow in a direction, with a wall under both of its ends. */
function isBridge(edges: Edge[], up: Point3): boolean {
  const { x, y } = getPlaneAxes({ normal: up });

  for (let step = 0; step < DIRECTION_COUNT; step++) {
    const angle = (step * Math.PI) / DIRECTION_COUNT;
    const getPosition = (point: Point3, turn: number) =>
      dot(point, x) * Math.cos(turn) + dot(point, y) * Math.sin(turn);
    const lines = edges.map(({ from, isHeld, to }) => ({
      isHeld,
      sides: [from, to].map((point) => getPosition(point, angle + Math.PI / 2)),
      spots: [from, to].map((point) => getPosition(point, angle)),
    }));
    const [first, last] = getBounds(lines.map(({ spots }) => spots));
    const [left, right] = getBounds(lines.map(({ sides }) => sides));
    const margin = (last - first) / 5;

    if (last - first > MAX_BRIDGE) {
      continue;
    }
    const areEndsHeld = [
      (spot: number) => spot <= first + margin,
      (spot: number) => spot >= last - margin,
    ].every(
      (isAtEnd) =>
        lines
          .filter(({ isHeld, spots }) => isHeld && spots.every(isAtEnd))
          .reduce((sum, { sides: [a, b] }) => sum + Math.abs(b - a), 0) >=
        (right - left) / 2,
    );
    if (areEndsHeld) {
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
