import { type Viewport } from '../../../../models/Viewport';
import { changePointSpace } from '../../../../utils/changePointSpace';
import { V } from '../../../../utils/math/Vector';

/**
 * Origin: top left corner of the viewport
 * Unit: viewport pixel
 *
 * Coordinates cannot be outside the viewport.
 */
type BoundedViewportSpaceCoordinates = {
  imageHeight: number;
  // Dimensions of the image in the viewport space
  imageWidth: number;

  // Position of the first image pixel in the viewport
  imageX0: number;
  // Position of the last image pixel in the viewport
  imageX1: number;

  imageY0: number;
  imageY1: number;
};

type RenderingProperties = {
  boundedViewportSpace: BoundedViewportSpaceCoordinates;
  leftLimit: number;
  rightLimit: number;
  viewportSpace: ViewportSpaceCoordinates;
};

/**
 * Origin: top left corner of the viewport
 * Unit: viewport pixel
 */
type ViewportSpaceCoordinates = {
  imageHeight: number;
  // Dimensions of the image in the viewport
  imageWidth: number;

  // Position of the first image pixel in the viewport space (can be outside the viewport)
  imageX0: number;
  // Position of the last image pixel in the viewport space (can be outside the viewport)
  imageX1: number;

  imageY0: number;
  imageY1: number;

  // Position of the last pixel in the viewport
  lastPixelX: number;
  lastPixelY: number;
};

export function getRenderingProperties(
  viewport: Viewport,
): RenderingProperties | undefined {
  const {
    camera,
    dataset,
    height,
    viewType,
    width,
    windowCenter,
    windowWidth,
  } = viewport;

  const leftLimit = Math.floor(windowCenter - windowWidth / 2);
  const rightLimit = Math.floor(windowCenter + windowWidth / 2);

  let viewportSpaceImageWidth: number;
  let viewportSpaceImageHeight: number;
  let viewportSpaceImageX0: number;
  let viewportSpaceImageY0: number;

  if (viewType === 'native') {
    const frame = dataset.findClosestFrame(camera.lookPoint);
    const { columns, imageCenter, pixelSpacing, rows } = frame;
    const lookPointViewport = changePointSpace(
      camera.lookPoint,
      dataset,
      viewport,
    );
    const frameCenterViewport = changePointSpace(
      imageCenter,
      dataset,
      viewport,
    );
    const zoom = viewport.getImageZoom();

    viewportSpaceImageWidth =
      (columns * zoom * pixelSpacing[0]) / pixelSpacing[1];
    viewportSpaceImageHeight = rows * zoom;

    viewportSpaceImageX0 =
      (width - viewportSpaceImageWidth) / 2 +
      frameCenterViewport[0] -
      lookPointViewport[0];

    viewportSpaceImageY0 =
      (height - viewportSpaceImageHeight) / 2 +
      frameCenterViewport[1] -
      lookPointViewport[1];
  } else {
    const imageDimensions = getImageDimensions(viewport);

    if (imageDimensions === undefined) {
      return undefined;
    }

    ({
      viewportSpaceImageHeight,
      viewportSpaceImageWidth,
      viewportSpaceImageX0,
      viewportSpaceImageY0,
    } = imageDimensions);
  }

  const viewportSpace = computeViewportSpaceCoordinates(
    viewport,
    viewportSpaceImageWidth,
    viewportSpaceImageHeight,
    viewportSpaceImageX0,
    viewportSpaceImageY0,
  );

  const { imageX0, imageX1, imageY0, imageY1, lastPixelX, lastPixelY } =
    viewportSpace;

  const isImageInViewport =
    imageY0 <= lastPixelY &&
    imageX0 <= lastPixelX &&
    imageY1 > 0 &&
    imageX1 > 0;

  if (!isImageInViewport) {
    return undefined;
  }

  const boundedViewportSpace =
    computeBoundedViewportSpaceCoordinates(viewportSpace);

  return {
    boundedViewportSpace,
    leftLimit,
    rightLimit,
    viewportSpace,
  };
}

function computeBoundedViewportSpaceCoordinates(
  viewportSpace: ViewportSpaceCoordinates,
): BoundedViewportSpaceCoordinates {
  const imageX0 = Math.max(viewportSpace.imageX0, 0);
  const imageY0 = Math.max(viewportSpace.imageY0, 0);

  const imageX1 = Math.min(viewportSpace.imageX1, viewportSpace.lastPixelX);
  const imageY1 = Math.min(viewportSpace.imageY1, viewportSpace.lastPixelY);

  const imageWidth = imageX1 - imageX0 + 1;
  const imageHeight = imageY1 - imageY0 + 1;

  return { imageHeight, imageWidth, imageX0, imageX1, imageY0, imageY1 };
}

function computeViewportSpaceCoordinates(
  viewport: Viewport,
  imageWidth: number,
  imageHeight: number,
  viewportSpaceImageX0: number,
  viewportSpaceImageY0: number,
): ViewportSpaceCoordinates {
  const { height, width } = viewport;

  const imageX0 = viewportSpaceImageX0;
  const imageY0 = viewportSpaceImageY0;

  const imageX1 = imageX0 + imageWidth - 1;
  const imageY1 = imageY0 + imageHeight - 1;

  const lastPixelX = width - 1;
  const lastPixelY = height - 1;

  return {
    imageHeight,
    imageWidth,
    imageX0,
    imageX1,
    imageY0,
    imageY1,
    lastPixelX,
    lastPixelY,
  };
}

function getImageDimensions(viewport: Viewport):
  | undefined
  | {
      viewportSpaceImageHeight: number;
      viewportSpaceImageWidth: number;
      viewportSpaceImageX0: number;
      viewportSpaceImageY0: number;
    } {
  const { dataset } = viewport;
  const viewportBasis = viewport.getWorldBasis();
  const viewportOrigin = viewport.getWorldOrigin();
  const plane = [
    viewportOrigin,
    V(viewportOrigin).add(viewportBasis[0]),
    V(viewportOrigin).add(viewportBasis[1]),
  ];
  const intersections = viewport.is3D()
    ? dataset.volume!.getProjections(plane)
    : dataset.volume!.getIntersections(plane);

  if (intersections.length === 0) {
    return undefined;
  }

  const intersectionsDisplay = intersections.map((i) =>
    changePointSpace(i, dataset, viewport),
  );
  const intersectionsDisplayHorizontal = intersectionsDisplay.map((i) => i[0]);
  const intersectionsDisplayVertical = intersectionsDisplay.map((i) => i[1]);
  const viewportSpaceImageX0 = Math.min(...intersectionsDisplayHorizontal);
  const viewportSpaceImageY0 = Math.min(...intersectionsDisplayVertical);
  const viewportSpaceImageX1 = Math.max(...intersectionsDisplayHorizontal);
  const viewportSpaceImageY1 = Math.max(...intersectionsDisplayVertical);

  const viewportSpaceImageWidth =
    viewportSpaceImageX1 - viewportSpaceImageX0 + 1;

  const viewportSpaceImageHeight =
    viewportSpaceImageY1 - viewportSpaceImageY0 + 1;

  return {
    viewportSpaceImageHeight,
    viewportSpaceImageWidth,
    viewportSpaceImageX0,
    viewportSpaceImageY0,
  };
}
