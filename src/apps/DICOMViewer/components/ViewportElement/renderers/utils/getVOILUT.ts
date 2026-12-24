import { type VOILUT } from '@/apps/DICOMViewer/interfaces/VOILUT';
import { type Viewport } from '@/apps/DICOMViewer/models/Viewport';
import { loadVOILUT } from '@/apps/DICOMViewer/utils/loadVOILUT';

// Makes the slice stand out inside the volume box
const OBLIQUE_BACKGROUND = 10;

export function getVOILUT({
  lutComponents,
  viewType,
  windowWidth,
}: Viewport): VOILUT {
  if (lutComponents !== undefined) {
    return loadVOILUT(lutComponents, windowWidth);
  }

  const background = viewType === 'oblique' ? OBLIQUE_BACKGROUND : 0;
  const table: number[][] = [];

  for (let i = 0; i < windowWidth; i++) {
    const value = Math.max(Math.floor((i / windowWidth) * 256), background);
    table[i] = [value, value, value];
  }

  return { table, windowWidth };
}
