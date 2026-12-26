import { type VOILUT } from '@/apps/DICOMViewer/interfaces/VOILUT';
import { type Viewport } from '@/apps/DICOMViewer/models/Viewport';
import { loadVOILUT } from '@/apps/DICOMViewer/utils/loadVOILUT';

export function getVOILUT({
  lutComponents,
  windowWidth,
}: Pick<Viewport, 'lutComponents' | 'windowWidth'>): VOILUT {
  if (lutComponents !== undefined) {
    return loadVOILUT(lutComponents, windowWidth);
  }

  const table: number[][] = [];

  for (let i = 0; i < windowWidth; i++) {
    const value = Math.round((i / (windowWidth - 1)) * 255);
    table[i] = [value, value, value];
  }

  return { table, windowWidth };
}
