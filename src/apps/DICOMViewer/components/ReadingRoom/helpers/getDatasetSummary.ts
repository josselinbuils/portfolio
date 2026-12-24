import { type Dataset } from '../../../models/Dataset';

export function getDatasetSummary({ frames }: Dataset): string {
  const { dicom, spacingBetweenSlices } = frames[0];

  return [
    dicom.modality,
    frames.length > 1 ? `${frames.length} slices` : '1 slice',
    frames.length > 1 && `${Number(spacingBetweenSlices.toFixed(2))} mm`,
  ]
    .filter(Boolean)
    .join(', ');
}
