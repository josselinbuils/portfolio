import { VIEW_TYPES_3D } from '../constants';
import { type ViewType } from '../interfaces/ViewType';
import { type Frame } from '../models/Frame';
import { isVolume } from './isVolume';

/** Most of them find the tissues by their density, which only a CT scan measures. */
const VIEW_TYPES_BY_MODALITY: Partial<Record<string, readonly ViewType[]>> = {
  CT: VIEW_TYPES_3D,
  MR: ['skin', 'cut'],
};

export function get3DViewTypes(frames: Frame[]): readonly ViewType[] {
  return (
    (isVolume(frames) &&
      VIEW_TYPES_BY_MODALITY[frames[0].dicom.modality ?? '']) ||
    []
  );
}
