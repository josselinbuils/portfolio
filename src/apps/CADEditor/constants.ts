import { type FeatureType } from './types/Feature';

export const BODY_COLORS = [
  '#a7b6c8',
  '#d9b382',
  '#86bfb0',
  '#c596ac',
  '#b0c184',
];

export const FEATURE_LABELS: Record<FeatureType, string> = {
  box: 'Box',
  chamfer: 'Chamfer',
  combine: 'Combine',
  cylinder: 'Cylinder',
  extrude: 'Extrude',
  fillet: 'Fillet',
  import: 'Import',
  move: 'Move',
  revolve: 'Revolve',
  sketch: 'Sketch',
  sphere: 'Sphere',
};
