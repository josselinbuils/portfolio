import { type Viewport } from '@/apps/DICOMViewer/models/Viewport';
import { V } from '@/apps/DICOMViewer/utils/math/Vector';

// TODO create Image CoordinateSpace class
export function getImageWorldBasis(viewport: Viewport): number[][] {
  const { camera, dataset } = viewport;
  const cameraBasis = camera.getWorldBasis();
  const horizontalVoxelSpacing = Math.abs(
    V(dataset.voxelSpacing).dot(cameraBasis[0]),
  );
  const verticalVoxelSpacing = Math.abs(
    V(dataset.voxelSpacing).dot(cameraBasis[1]),
  );

  return [
    V(cameraBasis[0]).scale(horizontalVoxelSpacing),
    V(cameraBasis[1]).scale(verticalVoxelSpacing),
  ];
}
