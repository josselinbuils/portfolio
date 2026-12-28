import { type Shape3D } from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { type BodyMesh } from '../../../types/Model';
import {
  type PrintProblem,
  type PrintReport,
  type PrintSide,
} from '../../../types/PrintReport';
import { add, cross, normalise, subtract } from '../../../utils/plane';
import { getVolume } from '../getVolume';
import { meshShape } from '../meshShape';
import { findBestSides } from './findBestSides';
import { findOverhangs, type Overhang } from './findOverhangs';
import { findSupports } from './findSupports';
import { getBed } from './getBed';
import { getPoint, getPrintMesh, type PrintMesh } from './getPrintMesh';
import { measureWalls, type Walls } from './measureWalls';

/** Of a wall, in lines of plastic. */
const MIN_LINES = 2;
/** The meshes are not precise enough for less, in millimetres. */
const PRECISION = 0.05;

/** What does not depend on the side that a body lies on. */
const inspections = new WeakMap<
  BodyMesh,
  { bestSides: PrintSide[]; walls: Walls }
>();

/** Without a direction, the body lies on its best side. */
export function checkPrint(
  shape: Shape3D,
  nozzle: number,
  down?: Point3,
): PrintReport {
  const mesh = meshShape(shape);
  const printMesh = getPrintMesh(mesh);
  const { bestSides, walls } = inspections.get(mesh) ?? {
    bestSides: findBestSides(mesh),
    walls: measureWalls(printMesh),
  };
  inspections.set(mesh, { bestSides, walls });

  const { bed, size } = getBed(
    mesh.vertices,
    down ?? bestSides.at(0)?.normal ?? [0, 0, -1],
  );
  const overhangs = findOverhangs(printMesh, bed);

  return {
    bed,
    bestSides,
    overhang:
      overhangs.length > 0 ? getMiddle(printMesh, overhangs[0]) : undefined,
    overhangs: Uint32Array.from(
      overhangs
        .flatMap(({ triangles }) => triangles)
        .flatMap((triangle) => [
          3 * triangle,
          3 * triangle + 1,
          3 * triangle + 2,
        ]),
      (corner) => mesh.triangles[corner],
    ),
    size,
    supportArea: overhangs.reduce((sum, { area }) => sum + area, 0),
    supports: findSupports(printMesh, bed, overhangs),
    ...findThinWalls(walls, MIN_LINES * nozzle - PRECISION),
    volume: getVolume(shape),
  };
}

function findThinWalls(
  { corners, thicknesses }: Walls,
  minThickness: number,
): Pick<PrintReport, 'thinnestWall' | 'thinWalls'> {
  const thinWalls: number[] = [];
  let thinnest = -1;

  thicknesses.forEach((thickness, index) => {
    if (thickness < (thicknesses[thinnest] ?? Infinity)) {
      thinnest = index;
    }
    if (thickness < minThickness) {
      thinWalls.push(...corners.subarray(9 * index, 9 * index + 9));
    }
  });
  if (thinnest < 0) {
    return { thinWalls: new Float32Array() };
  }
  const [a, b, c] = [0, 1, 2].map((corner) =>
    getPoint(corners, 3 * thinnest + corner),
  );
  return {
    thinnestWall: {
      normal: normalise(cross(subtract(b, a), subtract(c, a))),
      point: a,
      thickness: thicknesses[thinnest],
    },
    thinWalls: new Float32Array(thinWalls),
  };
}

/** Of its largest triangle, which is always on it. */
function getMiddle(
  { areas, corners, normals }: PrintMesh,
  { triangles }: Overhang,
): PrintProblem {
  const largest = triangles.reduce((result, triangle) =>
    areas[triangle] > areas[result] ? triangle : result,
  );
  const [a, b, c] = [0, 1, 2].map((corner) =>
    getPoint(corners, 3 * largest + corner),
  );
  return {
    normal: getPoint(normals, largest),
    point: add([0, 0, 0], add(add(a, b), c), 1 / 3),
  };
}
