import { type BodyMesh } from '../../../types/Model';
import { type PrintSide } from '../../../types/PrintReport';
import { add, dot } from '../../../utils/plane';
import { findOverhangs } from './findOverhangs';
import { getBed } from './getBed';
import { getPrintMesh } from './getPrintMesh';

/** How many directions are tried. */
const MAX_TRIES = 20;
const SIDE_COUNT = 3;
/** Of the largest side. A body would not hold on the smaller ones. */
const MIN_AREA_RATIO = 0.2;
const TOLERANCE = 0.05;

/** The large flat sides that need the fewest supports. */
export function findBestSides(mesh: BodyMesh): PrintSide[] {
  const printMesh = getPrintMesh(mesh);
  const faces = mesh.faces.flatMap(({ center, count, normal, start }, index) =>
    normal
      ? [
          {
            area: printMesh.areas
              .subarray(start / 3, (start + count) / 3)
              .reduce((sum, area) => sum + area, 0),
            center,
            index,
            normal,
          },
        ]
      : [],
  );
  const sides = [
    ...Map.groupBy(faces, ({ normal }) =>
      normal.map((value) => Math.round(value * 1000) + 0).join(),
    ).values(),
  ]
    .map((group) => ({ area: getArea(group), group }))
    .sort((a, b) => b.area - a.area)
    .slice(0, MAX_TRIES)
    .flatMap(({ group }) => {
      const { normal } = group[0];
      const { bed } = getBed(mesh.vertices, normal);
      const level = dot(bed.origin, normal);
      // The others are higher than the bed
      const lowFaces = group
        .filter(({ center }) => level - dot(center, normal) < TOLERANCE)
        .sort((a, b) => b.area - a.area);

      return lowFaces.length > 0
        ? [{ area: getArea(lowFaces), bed, faceIndex: lowFaces[0].index }]
        : [];
    });
  const minArea = MIN_AREA_RATIO * Math.max(...sides.map(({ area }) => area));

  return sides
    .filter(({ area }) => area >= minArea)
    .map(({ area, bed, faceIndex }) => {
      const supportArea = getArea(findOverhangs(printMesh, bed));

      return {
        faceIndex,
        normal: add([0, 0, 0], bed.normal, -1),
        // The largest one of the sides that need as much
        score: supportArea - area / 100,
        supportArea,
      };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, SIDE_COUNT)
    .map(({ score: _, ...side }) => side);
}

function getArea(items: { area: number }[]): number {
  return items.reduce((sum, { area }) => sum + area, 0);
}
