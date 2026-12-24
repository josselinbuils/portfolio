import { type ViewType } from '../interfaces/ViewType';
import { Viewport } from '../models/Viewport';

/** The 3D views keep their angle, except when the same view is asked again. */
export function switchViewType(
  viewport: Viewport,
  viewType: ViewType,
): Viewport {
  const { camera, dataset, rendererType } = viewport;
  const newViewport = Viewport.create(dataset, viewType, rendererType);

  if (viewport.is3D() && newViewport.is3D() && viewport.viewType !== viewType) {
    newViewport.camera = camera;
  }
  return newViewport;
}
