import { type ViewType } from '../interfaces/ViewType';
import { Viewport } from '../models/Viewport';

/** From above, the plane of the cut is visible. */
const MAX_CUT_DIRECTION_Z = -0.3;

/** The 3D views keep their angle, except when the same view is asked again. */
export function switchViewType(
  viewport: Viewport,
  viewType: ViewType,
): Viewport {
  const { camera, dataset } = viewport;
  const newViewport = Viewport.create(dataset, viewType);

  if (
    viewport.is3D() &&
    newViewport.is3D() &&
    viewport.viewType !== viewType &&
    (viewType !== 'cut' || camera.getDirection()[2] < MAX_CUT_DIRECTION_Z)
  ) {
    newViewport.camera = camera;
  }
  return newViewport;
}
