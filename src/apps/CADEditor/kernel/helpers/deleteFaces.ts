import type {
  NCollection_List_TopoDS_Shape,
  TopoDS_Shape,
} from 'replicad-opencascadejs';

import {
  cast,
  Face,
  getOC,
  iterTopo,
  makeBox,
  measureVolume,
  type Shape3D,
} from 'replicad';

import { type Point3 } from '../../types/Feature';
import { FeatureError } from './FeatureError';
import { getHashCode } from './getHashCode';
import { combineShapes, isValid, runBoolean } from './runBoolean';

const FULL_TURN = 2 * Math.PI;
/** How far the faces around are extended, compared with what is deleted. */
const REACH = 5;
const TOLERANCE = 1e-3;

/** Closed space between the deleted faces and the ones around, extended. */
type Cell = { deleted: Set<number>; isFilled: boolean; solid: Shape3D };

/**
 * Removes faces from a solid by extending the ones around until they meet: what
 * is between is added to the body, or removed from it.
 */
export function deleteFaces(body: Shape3D, hashCodes: Set<number>): Shape3D {
  const { faces } = body;
  const groups = groupFaces(
    faces.filter(({ hashCode }) => hashCodes.has(hashCode)),
  );
  const cells = groups.flatMap((group) => closeGap(body, faces, group));
  const result = cells.reduce(
    (solid, { isFilled, solid: cell }) =>
      runBoolean(solid, cell, isFilled ? 'cut' : 'join'),
    body,
  );
  const expected = cells.reduce(
    (volume, { isFilled, solid }) =>
      volume + (isFilled ? -1 : 1) * measureVolume(solid),
    measureVolume(body),
  );

  if (
    !isValid(result) ||
    result.solids.length !== body.solids.length ||
    Math.abs(measureVolume(result) - expected) >
      TOLERANCE * Math.max(1, Math.abs(expected - measureVolume(body))) ||
    result.faces.length > faces.length - hashCodes.size
  ) {
    result.delete();
    throw new FeatureError(
      'The body cannot be closed without these faces. Try with fewer of them, or with the ones around.',
    );
  }
  return result;
}

/** Finds what to add or to remove so that connected faces disappear. */
function closeGap(body: Shape3D, faces: Face[], group: Face[]): Cell[] {
  const edges = new Set(
    group.flatMap((face) => face.edges.map(({ hashCode }) => hashCode)),
  );
  const deleted = new Set(group.map(({ hashCode }) => hashCode));
  const neighbours = faces.filter(
    (face) =>
      !deleted.has(face.hashCode) &&
      face.edges.some(({ hashCode }) => edges.has(hashCode)),
  );
  const [min, max] = getBounds(group);
  const reach =
    REACH * Math.hypot(...max.map((value, axis) => value - min[axis]));
  const corners = [
    min.map((value) => value - reach) as Point3,
    max.map((value) => value + reach) as Point3,
  ] as const;
  const cells = split(
    makeBox(...corners),
    group,
    neighbours.map((face) => extend(face, corners)),
  )
    // The others are open
    .filter(({ deleted: touched, solid }) => {
      const [start, end] = solid.boundingBox.bounds;
      return (
        touched.size > 0 &&
        start.every((value, axis) => value > corners[0][axis] + TOLERANCE) &&
        end.every((value, axis) => value < corners[1][axis] - TOLERANCE)
      );
    })
    .flatMap(({ deleted: touched, solid }): Cell[] => {
      const volume = measureVolume(solid);
      const share =
        measureVolume(
          combineShapes(body, solid, 'intersect', { simplify: false }),
        ) / volume;
      const isFilled = share > 0.5;

      // Something else of the body is in between
      return Math.abs(share - Number(isFilled)) > TOLERANCE
        ? []
        : [{ deleted: touched, isFilled, solid }];
    });
  const isClosed = (candidates: Cell[]) =>
    group.every(({ hashCode }) =>
      candidates.some(({ deleted: touched }) => touched.has(hashCode)),
    );
  const smallest = [true, false]
    .map((side) => cells.filter(({ isFilled }) => isFilled === side))
    .filter(isClosed)
    .sort((a, b) => getVolume(a) - getVolume(b))
    .at(0);

  if (smallest) {
    return smallest;
  }
  if (isClosed(cells)) {
    return cells;
  }
  throw new FeatureError(
    'The faces around do not meet once they are extended. Select the other faces to delete with it, like the bottom of a hole.',
  );
}

/** Makes a face larger than a box, whatever its outline. */
function extend(face: Face, [min, max]: readonly [Point3, Point3]): Face {
  const { BRep_Tool, BRepBuilderAPI_MakeFace } = getOC();
  const size = 2 * Math.hypot(...max.map((value, axis) => value - min[axis]));
  const { uMax, uMin, vMax, vMin } = face.UVBounds;
  const makeSurface = (u: [number, number], v: [number, number]) => {
    const surface = BRep_Tool.Surface(face.wrapped);
    const builder = new BRepBuilderAPI_MakeFace(surface, ...u, ...v, 1e-6);
    const result = new Face(builder.Face());
    builder.delete();
    surface.delete();

    return result;
  };

  switch (face.geomType) {
    case 'CONE': {
      const apex = getApex(face);
      return makeSurface(
        [0, FULL_TURN],
        vMin > apex
          ? [Math.max(apex, vMin - size), vMax + size]
          : [vMin - size, Math.min(apex, vMax + size)],
      );
    }
    case 'CYLINDRE':
      return makeSurface([0, FULL_TURN], [vMin - size, vMax + size]);
    case 'PLANE':
      return makeSurface(
        [uMin - size, uMax + size],
        [vMin - size, vMax + size],
      );
    case 'SPHERE':
      return makeSurface([0, FULL_TURN], [-Math.PI / 2, Math.PI / 2]);
    case 'TORUS':
      return makeSurface([0, FULL_TURN], [0, FULL_TURN]);
    default:
      return face;
  }
}

/** Where the radius of a cone, which grows evenly, is null. */
function getApex(face: Face): number {
  const { vMax, vMin } = face.UVBounds;
  const adaptor = new (getOC().BRepAdaptor_Surface)(face.wrapped, false);
  const [start, end] = [vMin, vMax].map((v) => {
    const [point, opposite] = [0, Math.PI].map((u) => adaptor.Value(u, v));
    const diameter = point.Distance(opposite);
    point.delete();
    opposite.delete();

    return diameter;
  });
  adaptor.delete();

  return vMin - (start * (vMax - vMin)) / (end - start);
}

function getBounds(faces: Face[]): [Point3, Point3] {
  const bounds = faces.map(({ boundingBox }) => boundingBox.bounds);

  return [
    [0, 1, 2].map((axis) =>
      Math.min(...bounds.map(([min]) => min[axis])),
    ) as Point3,
    [0, 1, 2].map((axis) =>
      Math.max(...bounds.map(([, max]) => max[axis])),
    ) as Point3,
  ];
}

function getVolume(cells: Cell[]): number {
  return cells.reduce((volume, { solid }) => volume + measureVolume(solid), 0);
}

/** Groups the faces that share edges. */
function groupFaces(faces: Face[]): Face[][] {
  return faces.reduce<Face[][]>((groups, face) => {
    const edges = new Set(face.edges.map(({ hashCode }) => hashCode));
    const isTouching = (group: Face[]) =>
      group.some((other) =>
        other.edges.some(({ hashCode }) => edges.has(hashCode)),
      );

    return [
      ...groups.filter((group) => !isTouching(group)),
      [face, ...groups.filter(isTouching).flat()],
    ];
  }, []);
}

/** Cuts a solid with faces, some of which are the deleted ones. */
function split(
  box: Shape3D,
  group: Face[],
  neighbours: Face[],
): { deleted: Set<number>; solid: Shape3D }[] {
  const oc = getOC();
  const splitter = new oc.BRepAlgoAPI_Splitter();
  splitter.SetArguments(new oc.NCollection_List_TopoDS_Shape([box.wrapped]));
  splitter.SetTools(
    new oc.NCollection_List_TopoDS_Shape(
      [...group, ...neighbours].map(({ wrapped }) => wrapped),
    ),
  );
  splitter.SetNonDestructive(true);
  splitter.SetToFillHistory(true);
  splitter.Build();
  // The deleted face that each face of the result comes from
  const origins = new Map(
    group.flatMap(({ hashCode, wrapped }) => {
      const images = toArray(splitter.Modified(wrapped));

      return (images.length > 0 ? images : [wrapped]).map((image) => [
        getHashCode(image),
        hashCode,
      ]);
    }),
  );
  const solids = [...iterTopo(splitter.Shape(), 'solid')].map(
    (shape) => cast(shape) as Shape3D,
  );
  splitter.delete();

  return solids.map((solid) => ({
    deleted: new Set(
      solid.faces.flatMap(({ hashCode }) => origins.get(hashCode) ?? []),
    ),
    solid,
  }));
}

function toArray(list: NCollection_List_TopoDS_Shape): TopoDS_Shape[] {
  const items: TopoDS_Shape[] = [];
  while (!list.IsEmpty()) {
    items.push(list.First());
    list.RemoveFirst();
  }
  return items;
}
