import { type ViewType } from '../interfaces/ViewType';
import { type Dataset } from '../models/Dataset';

export function getAvailableViewTypes({ is3D }: Dataset): ViewType[] {
  return is3D
    ? ['native', 'axial', 'coronal', 'sagittal', 'bones', 'skin', 'tissues']
    : ['native'];
}
