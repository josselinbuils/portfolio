import type { TopoDS_Shape } from 'replicad-opencascadejs';

import {
  assembleWire,
  basicFaceExtrusion,
  cast,
  type Edge,
  type Face,
  getOC,
  makeCircle,
  makeFace,
  makeLine,
  makePolygon,
  makeSphere,
  makeThreePointArc,
  measureVolume,
  revolution,
  type Shape3D,
  Vector,
} from 'replicad';

import { type Point3 } from '../../../types/Feature';
import { add, cross, dot, normalise, subtract } from '../../../utils/plane';
import { combineShapes, isValid } from '../runBoolean';

/** Evenly spread on a sphere. */
const DIRECTIONS = Array.from({ length: 60 }, (_, index): Point3 => {
  const z = (2 * index + 1) / 60 - 1;
  const radius = Math.sqrt(1 - z ** 2);
  const angle = index * Math.PI * (3 - Math.sqrt(5));

  return [radius * Math.cos(angle), radius * Math.sin(angle), z];
});
/** Sine of the angle under which two faces go on from each other. */
const MIN_ANGLE = 1e-3;
/** Where the curvature of a face is measured, between its bounds. */
const POSITIONS = [0.2, 0.5, 0.8];

export type WallOptions = {
  /** Hash codes of the faces that have a wall. */
  faces: Set<number>;
  /** Whether a single solid is made along the faces that go on from each other. */
  isGrouped: boolean;
  /** Tells whether a point is inside the walls. */
  isInside: (point: Point3) => boolean;
  openFaces: Set<number>;
  thickness: number;
};

type Corner = {
  point: Point3;
  /** Of the edges that end there. */
  tangents: Point3[];
};

/** Edge between two faces. */
type Joint = { edges: Edge[]; faces: Face[]; isSmooth: boolean; sides: Side[] };

/** Where an edge is on one of its two faces. */
type Side = {
  /** Goes away from the edge, on the face. */
  inward: Point3;
  normal: Point3;
};

/** Creates solids that cover the walls, inside the faces of a body. */
export function createWalls(body: Shape3D, options: WallOptions): Shape3D[] {
  const { isGrouped, isInside, openFaces, thickness } = options;
  const { faces } = body;
  // Their inside would be turned over: the ones around go on until they meet
  const folded = new Set(
    faces
      .filter((face) => isFolded(face, thickness))
      .map(({ hashCode }) => hashCode),
  );
  const joints = getJoints(faces);
  const isOpen = ({ hashCode }: Face) => openFaces.has(hashCode);
  // The walls that end on an open face may go beyond their own face
  const besideOpen = new Set(
    joints
      .filter(({ faces: both }) => both.some(isOpen))
      .flatMap((joint) => joint.faces),
  );
  const isThick = (face: Face) =>
    (options.faces.has(face.hashCode) || besideOpen.has(face)) &&
    !isOpen(face) &&
    !folded.has(face.hashCode);
  const thickFaces = faces.filter(isThick);
  const groups = isGrouped
    ? groupFaces(thickFaces, joints)
    : thickFaces.map((face) => [face]);
  /** The inner edges that end at each point. */
  const corners = new Map<string, Corner>();

  /** How far the wall of a face goes beyond an edge, for lack of one on the other face. */
  function getOverhang(joint: Joint, index: number): number {
    const otherFace = joint.faces[1 - index];
    const cosine = dot(joint.sides[0].normal, joint.sides[1].normal);

    if (folded.has(otherFace.hashCode)) {
      return 2 * thickness;
    }
    return isOpen(otherFace) && !joint.isSmooth && cosine > MIN_ANGLE
      ? (thickness * cosine) / Math.sqrt(1 - cosine ** 2)
      : 0;
  }

  const overhangs = joints.flatMap((joint) => {
    const { edges, faces: both, sides } = joint;

    if (dot(sides[0].inward, sides[1].normal) < MIN_ANGLE) {
      return both.flatMap((face, index) => {
        const width = isThick(face) ? getOverhang(joint, index) : 0;
        return width > 0
          ? [createStrip(edges[index], face, thickness, width)]
          : [];
      });
    }
    // The walls are round along the inner edges
    if (both.some(isOpen) || !isFollowed(joint, isInside, thickness)) {
      return [];
    }
    const [edge] = edges;
    [0, 1].forEach((position) => {
      const point = edge.pointAt(position).toTuple();
      const key = point.map((value) => value.toFixed(4)).join();
      const tangent = normalise(edge.tangentAt(position).toTuple());

      corners.set(key, {
        point,
        tangents: [...(corners.get(key)?.tangents ?? []), tangent],
      });
    });
    return [createTube(edge, thickness)];
  });

  return [
    ...groups.flatMap((group) => createSlabs(group, thickness)),
    ...overhangs,
    ...[...corners.values()]
      .filter((corner) => isTurning(corner, isInside, thickness))
      .map(({ point }) => makeSphere(thickness).translate(point)),
  ];
}

/** What is between a face and its inside, or some faces that go on from each other. */
function createSlab(faces: Face[], thickness: number): Shape3D {
  const { BRep_Tool, TopoDS_Builder, TopoDS_Shell } = getOC();
  const shell = new TopoDS_Shell();
  const shellBuilder = new TopoDS_Builder();

  try {
    shellBuilder.MakeShell(shell);
    faces.forEach(({ wrapped }) => shellBuilder.Add(shell, wrapped));

    // Nothing is left open around the face of a ball
    if (BRep_Tool.IsClosed(shell)) {
      return combineShapes(
        fillShell(shell),
        fillShell(offsetShell(shell, -thickness)),
        'cut',
        { simplify: false },
      );
    }
    const slab = thickenShell(shell, -thickness);

    // The kernel goes the wrong way from some of the cones
    return measureVolume(slab) > 0 ? slab : thickenShell(shell, thickness);
  } finally {
    [shellBuilder, shell].forEach((item) => item.delete());
  }
}

/** One solid for all of the faces, or one for each when the kernel fails. */
function createSlabs(faces: Face[], thickness: number): Shape3D[] {
  if (faces.length > 1) {
    try {
      const slab = createSlab(faces, thickness);

      if (isValid(slab)) {
        return [slab];
      }
    } catch {
      // Handled like an invalid solid
    }
  }
  return faces.map((face) => createSlab([face], thickness));
}

/** The same for what a face would be beyond one of its edges. */
function createStrip(
  edge: Edge,
  face: Face,
  thickness: number,
  width: number,
): Shape3D {
  const start = edge.startPoint.toTuple();
  const { inward, normal } = getSide(face, edge, 0);
  const circle = getCircle(edge);
  // Up to the center of a round edge
  const length =
    circle &&
    dot(inward, subtract(start, circle.center)) > MIN_ANGLE * circle.radius
      ? Math.min(width, 0.999 * circle.radius)
      : width;
  const end = add(start, inward, -length);

  return sweep(
    edge,
    makePolygon([
      start,
      end,
      add(end, normal, -thickness),
      add(start, normal, -thickness),
    ]),
  );
}

/** What is around an inner edge. */
function createTube(edge: Edge, thickness: number): Shape3D {
  const start = edge.startPoint.toTuple();
  const circle = getCircle(edge);

  if (circle && circle.radius < 1.001 * thickness) {
    const { center, direction, radius } = circle;
    const height = Math.sqrt(Math.max(thickness ** 2 - radius ** 2, 1e-4));
    const ends = [height, -height].map((offset) =>
      add(center, direction, offset),
    );
    const middle = add(start, normalise(subtract(start, center)), thickness);

    return sweep(
      edge,
      makeFace(
        assembleWire([
          makeThreePointArc(ends[0], middle, ends[1]),
          makeLine(ends[1], ends[0]),
        ]),
      ),
    );
  }
  return sweep(
    edge,
    makeFace(
      assembleWire([makeCircle(thickness, start, edge.tangentAt(0).toTuple())]),
    ),
  );
}

function fillShell(shell: TopoDS_Shape): Shape3D {
  const oc = getOC();
  const builder = new oc.BRepBuilderAPI_MakeSolid();
  builder.Add(oc.TopoDS.Shell(shell));
  const solid = cast(builder.Shape()) as Shape3D;
  builder.delete();

  return solid;
}

function getCircle(
  edge: Edge,
): { center: Point3; direction: Point3; radius: number } | undefined {
  if (edge.geomType !== 'CIRCLE') {
    return;
  }
  const adaptor = new (getOC().BRepAdaptor_Curve)(edge.wrapped);
  const circle = adaptor.Circle();
  const axis = circle.Axis();
  const [center, direction] = [axis.Location(), axis.Direction()];
  const result = {
    center: [center.X(), center.Y(), center.Z()] as Point3,
    direction: [direction.X(), direction.Y(), direction.Z()] as Point3,
    radius: circle.Radius(),
  };
  [center, direction, axis, circle, adaptor].forEach((item) => item.delete());

  return result;
}

/** Finds the edges between two faces. */
function getJoints(faces: Face[]): Joint[] {
  const items = faces.flatMap((face) =>
    face.edges.map((edge) => ({ edge, face })),
  );

  return [...Map.groupBy(items, ({ edge }) => edge.hashCode).values()].flatMap(
    (shared) => {
      const both = shared.map(({ face }) => face);

      // A round face may be on both sides of an edge
      if (both.length !== 2 || both[0] === both[1]) {
        return [];
      }
      const sides = shared.map(({ edge, face }) => getSide(face, edge, 0.5));

      return [
        {
          edges: shared.map(({ edge }) => edge),
          faces: both,
          isSmooth:
            Math.hypot(...subtract(sides[0].normal, sides[1].normal)) <
            MIN_ANGLE,
          sides,
        },
      ];
    },
  );
}

function getSide(face: Face, edge: Edge, position: number): Side {
  const { TopAbs_Orientation } = getOC();
  const normal = normalise(face.normalAt(edge.pointAt(position)).toTuple());
  const inward = normalise(cross(normal, edge.tangentAt(position).toTuple()));
  const isReversed =
    (edge.wrapped.Orientation() as unknown) ===
    TopAbs_Orientation.TopAbs_REVERSED;

  return { inward: add([0, 0, 0], inward, isReversed ? -1 : 1), normal };
}

/** Groups the faces that go on from each other. */
function groupFaces(faces: Face[], joints: Joint[]): Face[][] {
  const inner = joints.filter((joint) =>
    joint.faces.every((face) => faces.includes(face)),
  );
  const groups = inner
    .filter(({ isSmooth }) => isSmooth)
    .reduce(
      (result, { faces: both }) => {
        const isTouching = (group: Face[]) =>
          both.some((face) => group.includes(face));

        return [
          ...result.filter((group) => !isTouching(group)),
          result.filter(isTouching).flat(),
        ];
      },
      faces.map((face) => [face]),
    );

  return groups.flatMap((group) => {
    const own = inner.filter((joint) =>
      joint.faces.every((face) => group.includes(face)),
    );
    // The inside of the faces on both sides of a sharp edge would cross
    if (own.some(({ isSmooth }) => !isSmooth)) {
      return group.map((face) => [face]);
    }
    const flat = group.find(({ geomType }) => geomType === 'PLANE') ?? group[0];
    const isWhole = joints.every(
      (joint) =>
        joint.faces.some((face) => group.includes(face)) ===
        own.includes(joint),
    );

    return group.length > 1 && isWhole
      ? [[flat], group.filter((face) => face !== flat)]
      : [group];
  });
}

/** Whether the inside of a face is turned over, like the one of a small fillet. */
function isFolded(face: Face, thickness: number): boolean {
  if (face.geomType === 'PLANE') {
    return false;
  }
  const { BRepGProp_Face, gp_Pnt, gp_Vec } = getOC();
  const { uMax, uMin, vMax, vMin } = face.UVBounds;
  const properties = new BRepGProp_Face(face.wrapped, false);
  const point = new gp_Pnt();
  const vector = new gp_Vec();
  const rows = POSITIONS.map((u) =>
    POSITIONS.map((v) => {
      properties.Normal(
        uMin + u * (uMax - uMin),
        vMin + v * (vMax - vMin),
        point,
        vector,
      );
      const position: Point3 = [point.X(), point.Y(), point.Z()];

      return {
        inner: add(
          position,
          normalise([vector.X(), vector.Y(), vector.Z()]),
          -thickness,
        ),
        position,
      };
    }),
  );
  [vector, point, properties].forEach((item) => item.delete());
  const columns = POSITIONS.map((_, index) => rows.map((row) => row[index]));

  return [rows, columns].some((lines) =>
    lines.every((line) =>
      line.slice(1).every(({ inner, position }, index) => {
        const move = subtract(position, line[index].position);

        return (
          dot(move, subtract(inner, line[index].inner)) <=
          MIN_ANGLE * dot(move, move)
        );
      }),
    ),
  );
}

/** Whether the space between the walls goes around an inner edge. */
function isFollowed(
  { edges: [edge, otherEdge], faces }: Joint,
  isInside: WallOptions['isInside'],
  thickness: number,
): boolean {
  return POSITIONS.some((position) => {
    const point = edge.pointAt(position).toTuple();
    const [a, b] = [edge, otherEdge].map(
      (item, index) => getSide(faces[index], item, position).normal,
    );

    return [a, add(a, b), b].some((direction) =>
      isInside(add(point, normalise(direction), -thickness)),
    );
  });
}

/** Whether the space between the walls goes around a corner. */
function isTurning(
  { point, tangents }: Corner,
  isInside: WallOptions['isInside'],
  thickness: number,
): boolean {
  const [first] = tangents;

  return (
    (tangents.length !== 2 ||
      Math.hypot(...cross(first, tangents[1])) > MIN_ANGLE) &&
    DIRECTIONS.some((direction) => isInside(add(point, direction, thickness)))
  );
}

function offsetShell(shell: TopoDS_Shape, distance: number): TopoDS_Shape {
  const builder = new (getOC().BRepOffsetAPI_MakeOffsetShape)();
  builder.PerformBySimple(shell, distance);
  const result = builder.Shape();
  builder.delete();

  return result;
}

/** Moves a profile from the start of an edge to its end. */
function sweep(edge: Edge, profile: Face): Shape3D {
  const circle = getCircle(edge);

  if (edge.geomType === 'LINE') {
    const [start, end] = [edge.startPoint, edge.endPoint].map((point) =>
      point.toTuple(),
    );
    return basicFaceExtrusion(profile, new Vector(subtract(end, start)));
  }
  if (circle) {
    const { center, direction, radius } = circle;
    const angle = (edge.length / radius) * (180 / Math.PI);

    return revolution(profile, center, direction, Math.min(angle, 360));
  }
  const builder = new (getOC().BRepOffsetAPI_MakePipe)(
    assembleWire([edge]).wrapped,
    profile.wrapped,
  );
  const result = cast(builder.Shape()) as Shape3D;
  builder.delete();

  return result;
}

/** What a shell goes through until its offset. */
function thickenShell(shell: TopoDS_Shape, distance: number): Shape3D {
  const builder = new (getOC().BRepOffsetAPI_MakeThickSolid)();
  builder.MakeThickSolidBySimple(shell, distance);
  const solid = cast(builder.Shape()) as Shape3D;
  builder.delete();

  return solid;
}
