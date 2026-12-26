import { type ViewType } from '../interfaces/ViewType';
import { Viewport } from '../models/Viewport';
import { V } from './math/Vector';
import { getPoint, moveToPosition } from './slices';

/** From above, the plane of the cut is visible. */
const MAX_CUT_DIRECTION_Z = -0.3;

/**
 * The slices keep their contrast, their colors and the point looked at, the 3D
 * views their angle, except when the same view is asked again.
 */
export function switchViewType(
  viewport: Viewport,
  viewType: ViewType,
  point?: number[],
): Viewport {
  const { dataset, lutComponents, windowCenter, windowWidth } = viewport;
  const newViewport = Viewport.create(dataset, viewType);

  if (viewport.viewType === viewType) {
    return newViewport;
  }

  if (viewport.is3D()) {
    dataset.last3DViewport = viewport;
  } else {
    dataset.lastSliceProperties = {
      lutComponents,
      point: point ?? getPoint(viewport),
      windowCenter,
      windowWidth,
    };
  }

  return newViewport.is3D()
    ? restore3DView(newViewport)
    : restoreSlice(newViewport);
}

function restore3DView(viewport: Viewport): Viewport {
  const { dataset, viewType } = viewport;
  const { last3DViewport } = dataset;

  if (last3DViewport?.viewType === viewType) {
    return last3DViewport;
  }
  if (
    last3DViewport !== undefined &&
    (viewType !== 'cut' ||
      last3DViewport.camera.getDirection()[2] < MAX_CUT_DIRECTION_Z)
  ) {
    viewport.camera = last3DViewport.camera;
  }
  return viewport;
}

function restoreSlice(viewport: Viewport): Viewport {
  const slice = viewport.clone(viewport.dataset.lastSliceProperties ?? {});

  if (slice.point !== undefined) {
    moveToPosition(slice, V(slice.point).dot(slice.camera.getDirection()));
  }
  return slice;
}
