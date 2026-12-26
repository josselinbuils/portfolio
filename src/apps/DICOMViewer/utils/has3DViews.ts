import { type Frame } from '../models/Frame';
import { isVolume } from './isVolume';

/** They find the tissues by their density, which only a CT scan measures. */
export function has3DViews(frames: Frame[]): boolean {
  return isVolume(frames) && frames[0].dicom.modality === 'CT';
}
