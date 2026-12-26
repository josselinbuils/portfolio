import { type ViewType } from '../interfaces/ViewType';
import { type Dataset } from '../models/Dataset';
import { get3DViewTypes } from './get3DViewTypes';

export function getAvailableViewTypes({
  frames,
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
    ...get3DViewTypes(frames).filter(
      (viewType) => viewType !== 'vessels' || hasContrast,
    ),
  ];
}
