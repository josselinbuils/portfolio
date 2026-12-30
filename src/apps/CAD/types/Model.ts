import { type ScrewsPlan } from '../utils/screwPlan/planScrews';
import { type Feature, type Point3, type SketchShape } from './Feature';

export type Body = BodyMesh & { id: string };

/** How the bodies of a feature are called and look like, by body id. */
export type BodyLabels = Pick<Feature, 'bodyLooks' | 'bodyNames'>;

export type BodyMesh = {
  edges: MeshEdge[];
  faces: MeshFace[];
  /** Pairs of points, one pair per segment. */
  lines: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  vertices: Float32Array;
};

export type MeshEdge = MeshGroup & {
  hashCode: number;
  /** Points where a smooth curve goes from a part to the next one. */
  knots?: Point3[];
};

/** The normal is only set for the planar faces. */
export type MeshFace = MeshGroup & {
  /** Indices of the edges around it. */
  edges: number[];
  hashCode: number;
  normal?: Point3;
};

/** Range of points in the lines for an edge, of indices in the triangles for a face. */
export type MeshGroup = { center: Point3; count: number; start: number };

/** What the kernel sends back after a rebuild. */
export type Model = {
  /** Along which the distance of an assembly, or the spacing of a row, is set. */
  axis?: Plane;
  bodies: Body[];
  /** Message by feature id. */
  errors: Record<string, string>;
  /** What the imported files tell about their bodies, by feature id. */
  importedLabels: Record<string, BodyLabels>;
  /** New shapes of the sketches that followed a body, by sketch id. */
  movedSketches: Record<string, SketchShape[]>;
  /** Bodies as they are before the feature that something is being picked for. */
  pickableBodies?: Body[];
  /** Only while a body is being moved or scaled. */
  pivot?: Pivot;
  /** Only while they are being put. */
  screws?: ScrewsPlan;
  /** Plane by sketch id. */
  sketchPlanes: Record<string, Plane>;
};

/** What a body turns around, before being moved or scaled, and the size of this body. */
export type Pivot = { center: Point3; radius: number; size: Point3 };

export type Plane = { normal: Point3; origin: Point3 };
