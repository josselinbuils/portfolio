import { type ViewType } from './interfaces/ViewType';

export const VIEW_TYPE_LABELS: Record<ViewType, string> = {
  axial: 'Axial',
  bones: '3D Bones',
  coronal: 'Coronal',
  native: 'Native',
  oblique: 'Oblique',
  sagittal: 'Sagittal',
  skin: '3D Skin',
  tissues: '3D Tissues',
};

export const VIEW_TYPES_3D: readonly ViewType[] = ['bones', 'skin', 'tissues'];

export const VIEW_TYPES_WITH_ROTATION: readonly ViewType[] = [
  ...VIEW_TYPES_3D,
  'oblique',
];

export const ZOOM_MAX = 5;
export const ZOOM_MIN = 0.3;
