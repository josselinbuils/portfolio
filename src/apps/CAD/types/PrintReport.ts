import { type Point3 } from './Feature';
import { type Plane } from './Model';

/** A place to look at, from the side of its normal. */
export type PrintProblem = { normal: Point3; point: Point3 };

/** What to know before printing a body, in its own coordinates. */
export type PrintReport = {
  /** Its origin is under the middle of the body, and its normal goes up. */
  bed: Plane;
  /** The sides that need the fewest supports, the best one first. */
  bestSides: PrintSide[];
  /** The largest one. */
  overhang?: PrintProblem;
  /** What hangs in the air, as corners of the mesh of the body. */
  overhangs: Uint32Array;
  /** Width, depth and height. */
  size: Point3;
  /** Seen from above. */
  supportArea: number;
  /** Pairs of points. */
  supports: Float32Array;
  thinnestWall?: PrintProblem & { thickness: number };
  /** Three points per triangle. */
  thinWalls: Float32Array;
  volume: number;
};

/** The index is the one of a flat face that lies on the bed. */
export type PrintSide = {
  faceIndex: number;
  normal: Point3;
  supportArea: number;
};
