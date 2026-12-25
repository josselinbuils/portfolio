import { VIEW_TYPES_3D } from '../constants';
import { type ViewType } from '../interfaces/ViewType';
import { type Dataset } from '../models/Dataset';

export function getAvailableViewTypes({
  hasContrast,
  is3D,
}: Dataset): ViewType[] {
  if (!is3D) {
    return ['native'];
  }
  return [
    'native',
    'axial',
    'coronal',
    'sagittal',
    'oblique',
    ...VIEW_TYPES_3D.filter(
      (viewType) => viewType !== 'vessels' || hasContrast,
    ),
  ];
}
