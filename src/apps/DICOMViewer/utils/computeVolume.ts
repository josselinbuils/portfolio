import { type SharedProperties } from '../interfaces/SharedProperties';
import { type Frame } from '../models/Frame';
import { Volume } from '../models/Volume';
import { isVolume } from './isVolume';
import { V } from './math/Vector';

export function computeVolume(
  frames: Frame[],
  sharedProperties: SharedProperties,
): undefined | Volume {
  if (!isVolume(frames)) {
    return undefined;
  }

  const { voxelSpacing } = sharedProperties;
  const { columns, imageNormal, imageOrientation, rows } = frames[0];

  const dimensionsVoxels = [columns, rows, frames.length];
  const firstVoxelCenter = frames[0].imagePosition;
  const orientation = [...imageOrientation, imageNormal];
  const displayRatio = voxelSpacing.map((v) => v / voxelSpacing[1]);
  const dimensionsMm = dimensionsVoxels.map((dim, i) => dim * voxelSpacing[i]);
  const orientedDimensionsMm = orientation.map((orient, index) =>
    V(orient).scale(dimensionsMm[index]),
  );
  const orientedDimensionsVoxels = orientation.map((orient, index) =>
    V(orient).scale(dimensionsVoxels[index]),
  );

  // From 0, the center of the first voxel, to 1, the one of the last, on each axis
  const getPoint = (...ratios: number[]): number[] => {
    const point = V(firstVoxelCenter);

    orientedDimensionsMm.forEach((dimension, axis) =>
      point.add(V(dimension).scale(ratios[axis])),
    );
    orientation.forEach((vector, axis) =>
      point.sub(V(vector).scale(voxelSpacing[axis] * ratios[axis])),
    );
    return point;
  };

  const corners = {
    x0y0z0: getPoint(0, 0, 0),
    x0y0z1: getPoint(0, 0, 1),
    x0y1z0: getPoint(0, 1, 0),
    x0y1z1: getPoint(0, 1, 1),
    x1y0z0: getPoint(1, 0, 0),
    x1y0z1: getPoint(1, 0, 1),
    x1y1z0: getPoint(1, 1, 0),
    x1y1z1: getPoint(1, 1, 1),
  };

  return new Volume({
    center: getPoint(0.5, 0.5, 0.5),
    corners,
    dimensionsMm,
    dimensionsVoxels,
    displayRatio,
    firstVoxelCenter,
    orientation,
    orientedDimensionsMm,
    orientedDimensionsVoxels,
    voxelSpacing,
  });
}
