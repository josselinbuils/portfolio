import {
  BufferAttribute,
  BufferGeometry,
  FrontSide,
  LineBasicMaterial,
  LineSegments,
  type Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';

import { BODY_COLORS, PRINT_COLORS } from '../../../constants';
import { type PrintCheck } from '../../../store/useCADStore';
import { type Point3 } from '../../../types/Feature';
import { type Body, type Plane } from '../../../types/Model';
import {
  type PrintProblem,
  type PrintReport,
} from '../../../types/PrintReport';
import { BodyFaces } from './createBodyObjects';
import { getPlaneMatrix } from './getPlaneMatrix';
import { type ShownBody } from './Scene3D';

/** Of the lines of the bed, in millimetres. */
const BED_STEP = 10;

const SURFACE = {
  metalness: 0.15,
  // In front of the body, behind its edges
  polygonOffset: true,
  polygonOffsetFactor: 0.5,
  polygonOffsetUnits: 0.5,
  roughness: 0.5,
};

export const printMaterials = {
  overhang: new MeshStandardMaterial({
    ...SURFACE,
    color: PRINT_COLORS.overhang,
  }),
  support: new LineMaterial({
    color: PRINT_COLORS.overhang,
    linewidth: 1.6,
    opacity: 0.5,
    transparent: true,
  }),
  thinWall: new MeshStandardMaterial({
    ...SURFACE,
    color: PRINT_COLORS.thinWall,
  }),
};

// The body is seen through the bed from below
const plateMaterial = new MeshBasicMaterial({
  color: '#36424e',
  side: FrontSide,
});
const plateLineMaterial = new LineBasicMaterial({ color: '#5a6876' });

/** A body on its bed, where the horizontal plane is. */
export type PrintView = {
  layPlane: (plane: Plane) => Plane;
  layProblem: (problem: PrintProblem) => PrintProblem;
  report: PrintReport;
  shownBody: ShownBody;
  /** Pairs of points. */
  supports: Float32Array;
  /** Three points per triangle. */
  thinWalls: Float32Array;
};

export function createPrintObjects({
  report: { overhangs, size },
  shownBody: { body },
  supports,
  thinWalls,
}: PrintView): Object3D[] {
  const thinGeometry = new BufferGeometry().setAttribute(
    'position',
    new BufferAttribute(thinWalls, 3),
  );
  thinGeometry.computeVertexNormals();

  return [
    ...createPlate(size),
    new BodyFaces({ ...body, triangles: overhangs }, printMaterials.overhang),
    new Mesh(thinGeometry, printMaterials.thinWall),
    ...(supports.length > 0
      ? [
          new LineSegments2(
            new LineSegmentsGeometry().setPositions(supports),
            printMaterials.support,
          ),
        ]
      : []),
  ];
}

/** The faces and the edges are still described as they are on the body, to find them there. */
export function createPrintView({ body, ...report }: PrintCheck): PrintView {
  const matrix = getPlaneMatrix(report.bed).invert();
  const { lines, normals, vertices } = body;
  const layDirection = (direction: Point3): Point3 =>
    new Vector3(...direction).transformDirection(matrix).toArray();
  const layPoint = (point: Point3): Point3 =>
    new Vector3(...point).applyMatrix4(matrix).toArray();

  return {
    layPlane: ({ normal, origin }) => ({
      normal: layDirection(normal),
      origin: layPoint(origin),
    }),
    layProblem: ({ normal, point }) => ({
      normal: layDirection(normal),
      point: layPoint(point),
    }),
    report,
    shownBody: {
      body: {
        ...body,
        lines: layPoints(lines, matrix),
        normals: new BufferAttribute(normals.slice(), 3).transformDirection(
          matrix,
        ).array as Float32Array,
        vertices: layPoints(vertices, matrix),
      } satisfies Body,
      index: 0,
      // Whatever its own color, the ones of the problems stand out
      look: { color: BODY_COLORS[0], material: 'plastic' },
    },
    supports: layPoints(report.supports, matrix),
    thinWalls: layPoints(report.thinWalls, matrix),
  };
}

/** A little under the body, which would flicker with it. */
function createPlate([width, depth]: Point3): Object3D[] {
  const [x, y] = [width, depth].map(
    (value) => Math.ceil((value / 2 + BED_STEP / 2) / BED_STEP) * BED_STEP,
  );
  const points: number[] = [];

  for (let position = -x; position <= x; position += BED_STEP) {
    points.push(position, -y, 0, position, y, 0);
  }
  for (let position = -y; position <= y; position += BED_STEP) {
    points.push(-x, position, 0, x, position, 0);
  }
  const lines = new LineSegments(
    new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array(points), 3),
    ),
    plateLineMaterial,
  );
  const plate = new Mesh(new PlaneGeometry(2 * x, 2 * y), plateMaterial);
  const gap = Math.max(width, depth) / 1000;
  lines.position.z = -gap;
  plate.position.z = -2 * gap;

  return [plate, lines];
}

function layPoints(points: Float32Array, matrix: Matrix4): Float32Array {
  return new BufferAttribute(points.slice(), 3).applyMatrix4(matrix)
    .array as Float32Array;
}
