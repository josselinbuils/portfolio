import { type Point3 } from './Feature';
import { type BodySelection } from './Selection';

/** What can be known of one item, or of two of them. */
export type Measure = {
  /** Between two lines or planes, in degrees, up to 90. */
  angle?: number;
  area?: number;
  /** The most useful one comes first. */
  distances: MeasuredDistance[];
  length?: number;
  position?: Point3;
  radius?: number;
  /** Along X, Y and Z. */
  size?: Point3;
  volume?: number;
};

/** The circles and the cylinders are also measured from their axis. */
export type MeasuredDistance = {
  from: Point3;
  kind: 'axes' | 'axis' | 'shortest';
  to: Point3;
  value: number;
};

/** The points are the ends of the edges. */
export type MeasuredItem = BodySelection | { kind: 'point'; point: Point3 };
