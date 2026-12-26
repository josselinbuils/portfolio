import { type Measure } from '../../../interfaces/Measure';
import { type Dataset } from '../../../models/Dataset';
import { type Viewport } from '../../../models/Viewport';
import { V } from '../../../utils/math/Vector';
import { getSlices } from '../../../utils/slices';

const MIN_ALIGNMENT = 0.999999; // Cosine of the angle between two slices

export function getLength(
  { ends: [start, end] }: Measure,
  { frames }: Dataset,
): string {
  const length = V(start).distance(end);

  if (frames[0].dicom.pixelSpacing === undefined) {
    return `${Math.round(length)} px`;
  }
  return length >= 10
    ? `${(length / 10).toFixed(2)} cm`
    : `${length.toFixed(1)} mm`;
}

/** Whether the viewport shows the slice where the measure was drawn. */
export function isOnSlice(
  { direction, ends }: Measure,
  viewport: Viewport,
): boolean {
  const { camera } = viewport;
  const distance = V(ends[0]).sub(camera.lookPoint).dot(direction);

  return (
    Math.abs(V(direction).dot(camera.getDirection())) > MIN_ALIGNMENT &&
    Math.abs(distance) < getSlices(viewport).spacing / 2
  );
}
