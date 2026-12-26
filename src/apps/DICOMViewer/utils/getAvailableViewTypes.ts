import { VIEW_TYPES_3D } from '../constants';
import { type ViewType } from '../interfaces/ViewType';
import { type Dataset } from '../models/Dataset';
import { has3DViews } from './has3DViews';

export function getAvailableViewTypes({
  frames,
  hasContrast,
  is3D,
}: Dataset): ViewType[] {
  if (!is3D) {
    return ['native'];
  }
  const viewTypes3D = has3DViews(frames) ? VIEW_TYPES_3D : [];

  return [
    'native',
    'axial',
    'coronal',
    'sagittal',
    'oblique',
    ...viewTypes3D.filter((viewType) => viewType !== 'vessels' || hasContrast),
  ];
}
