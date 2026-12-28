import { type ViewType } from '../../../interfaces/ViewType';
import { type Dataset } from '../../../models/Dataset';
import { Viewport } from '../../../models/Viewport';
import { V } from '../../../utils/math/Vector';

/** Fills a square with the volume, a tall one shows its upper part. */
export function createThumbnail(
  dataset: Dataset,
  viewType: ViewType,
): Viewport {
  const viewport = Viewport.create(dataset, viewType);
  const { camera } = viewport;
  const height = camera.baseFieldOfView;
  const width = dataset.volume!.getOrientedDimensionMm(
    camera.getWorldBasis()[0],
  );
  const direction = camera.getDirection();

  camera.aspectRatio = 1;
  camera.fieldOfView = Math.min(height, width);
  camera.lookPoint = V(camera.lookPoint).add(
    V(camera.upVector).scale((height - camera.fieldOfView) * 0.3),
  );
  camera.eyePoint = V(camera.lookPoint).sub(direction);

  return viewport;
}
