import { type FeatureType, type MaterialId } from './types/Feature';
import { type MeasuredDistance } from './types/Measure';

export const BODY_COLORS = [
  '#a7b6c8',
  '#d9b382',
  '#86bfb0',
  '#c596ac',
  '#b0c184',
];

/** Proposed for the bodies, the default ones first. */
export const COLORS: { color: string; label: string }[] = [
  { color: BODY_COLORS[0], label: 'Blue gray' },
  { color: BODY_COLORS[1], label: 'Sand' },
  { color: BODY_COLORS[2], label: 'Sea green' },
  { color: BODY_COLORS[3], label: 'Mauve' },
  { color: BODY_COLORS[4], label: 'Sage' },
  { color: '#f2f3f5', label: 'White' },
  { color: '#8b929b', label: 'Gray' },
  { color: '#2f343b', label: 'Black' },
  { color: '#d64541', label: 'Red' },
  { color: '#ee8434', label: 'Orange' },
  { color: '#f2c53d', label: 'Yellow' },
  { color: '#4fa65b', label: 'Green' },
  { color: '#2a9d9a', label: 'Teal' },
  { color: '#3b7dd8', label: 'Blue' },
  { color: '#7d5bc4', label: 'Purple' },
  { color: '#e27fb0', label: 'Pink' },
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
  deleteBody: 'Delete body',
  deleteFace: 'Delete face',
  extrude: 'Extrude',
  fillet: 'Fillet',
  hole: 'Screw hole',
  hollow: 'Hollow',
  import: 'Import',
  lid: 'Box and lid',
  mirror: 'Mirror',
  move: 'Move',
  pattern: 'Pattern',
  revolve: 'Revolve',
  scale: 'Scale',
  screw: 'Screw',
  sketch: 'Sketch',
  sphere: 'Sphere',
  thread: 'Thread',
};

/** Of what would go wrong on a 3D printer. */
export const PRINT_COLORS = { overhang: '#e0452f', thinWall: '#a855f7' };

export type Material = {
  /** The bodies keep their own color when there is none. */
  color?: string;
  label: string;
  metalness: number;
  opacity: number;
  roughness: number;
};

/** The bodies are made of plastic unless told otherwise. */
export const MATERIALS: Record<MaterialId, Material> = {
  aluminium: {
    color: '#d3d7db',
    label: 'Aluminium',
    metalness: 0.6,
    opacity: 1,
    roughness: 0.42,
  },
  brass: {
    color: '#dcb765',
    label: 'Brass',
    metalness: 0.65,
    opacity: 1,
    roughness: 0.28,
  },
  copper: {
    color: '#d98f6c',
    label: 'Copper',
    metalness: 0.65,
    opacity: 1,
    roughness: 0.28,
  },
  glass: {
    color: '#cfe8ee',
    label: 'Glass',
    metalness: 0,
    opacity: 0.35,
    roughness: 0.05,
  },
  matte: {
    label: 'Matte plastic',
    metalness: 0,
    opacity: 1,
    roughness: 0.95,
  },
  plastic: { label: 'Plastic', metalness: 0.15, opacity: 1, roughness: 0.5 },
  rubber: {
    color: '#3b4048',
    label: 'Rubber',
    metalness: 0,
    opacity: 1,
    roughness: 0.8,
  },
  steel: {
    color: '#b3b9c0',
    label: 'Steel',
    metalness: 0.65,
    opacity: 1,
    roughness: 0.3,
  },
};
