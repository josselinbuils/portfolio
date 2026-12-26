import { type FeatureType } from './types/Feature';
import { type MeasuredDistance } from './types/Measure';

export const BODY_COLORS = [
  '#a7b6c8',
  '#d9b382',
  '#86bfb0',
  '#c596ac',
  '#b0c184',
];

export const DISTANCE_LABELS: Record<MeasuredDistance['kind'], string> = {
  axes: 'Between axes',
  axis: 'From the axis',
  shortest: 'Shortest',
};

export const FEATURE_LABELS: Record<FeatureType, string> = {
  assemble: 'Assemble',
  box: 'Box',
  chamfer: 'Chamfer',
  combine: 'Combine',
  cylinder: 'Cylinder',
  extrude: 'Extrude',
  fillet: 'Fillet',
  import: 'Import',
  mirror: 'Mirror',
  move: 'Move',
  pattern: 'Pattern',
  revolve: 'Revolve',
  sketch: 'Sketch',
  sphere: 'Sphere',
};
