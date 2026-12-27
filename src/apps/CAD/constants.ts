import { type FeatureType, type MaterialId } from './types/Feature';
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
  deleteFace: 'Delete face',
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
