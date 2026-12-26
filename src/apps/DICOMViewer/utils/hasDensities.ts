import { type Dataset } from '../models/Dataset';

/** In Hounsfield units, while the values of an MR scan have no unit. */
export function hasDensities({ frames }: Dataset): boolean {
  return frames[0].dicom.modality === 'CT';
}
