import { type BasePlane } from '../../types/Feature';

export const BASE_PLANES: { label: string; plane: BasePlane }[] = [
  { label: 'Top (XY)', plane: 'XY' },
  { label: 'Front (XZ)', plane: 'XZ' },
  { label: 'Right (YZ)', plane: 'YZ' },
];

export const MIN_LENGTH = 0.01;
