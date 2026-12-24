import { type Dataset } from '@/apps/DICOMViewer/models/Dataset';
import { type Frame } from '@/apps/DICOMViewer/models/Frame';
import { type Viewport } from '@/apps/DICOMViewer/models/Viewport';
import { type Volume } from '@/apps/DICOMViewer/models/Volume';
import { changePointSpace } from '@/apps/DICOMViewer/utils/changePointSpace';
import { V } from '@/apps/DICOMViewer/utils/math/Vector';

import { type Renderer } from '../Renderer';
import {
  BOX_LINE_WIDTH,
  BOX_OPACITY_BEHIND,
  BOX_OPACITY_FRONT,
  BOX_POINT_RADIUS,
  computeVolumeBox,
} from '../utils/computeVolumeBox';
import { getImageWorldBasis } from '../utils/getImageWorldBasis';
import {
  getRenderingProperties,
  type RenderingProperties,
  type ViewportSpaceCoordinates,
} from '../utils/getRenderingProperties';
import { getVOILUT } from '../utils/getVOILUT';
import { drawImageData, drawLine, drawPoint } from './utils/draw';
import { getCanvasRenderingContexts } from './utils/getCanvasRenderingContexts';

const BOX_STYLE_LINES_BEHIND = `rgba(255, 255, 255, ${BOX_OPACITY_BEHIND})`;
const BOX_STYLE_LINES_FRONT = `rgba(255, 255, 255, ${BOX_OPACITY_FRONT})`;
const BOX_STYLE_POINTS = 'red';
const OUTSIDE_VOLUME = -Number.MAX_SAFE_INTEGER;

export class JSVolumeRenderer implements Renderer {
  private readonly context: CanvasRenderingContext2D;
  // Colors are packed as in the image data, without their alpha
  private lut?: { colors: Int32Array; windowWidth: number };
  private readonly renderingContext: CanvasRenderingContext2D;
  private unsubscribeToViewportUpdates?: () => void;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const { context, renderingContext } = getCanvasRenderingContexts(canvas);
    this.context = context;
    this.renderingContext = renderingContext;
  }

  destroy() {
    this.unsubscribeToViewportUpdates?.();
  }

  init(viewport: Viewport) {
    this.unsubscribeToViewportUpdates = viewport.onUpdate.subscribe((key) => {
      if (['lutComponents', 'viewType'].includes(key)) {
        delete this.lut;
      }
    });
  }

  async render(viewport: Viewport): Promise<void> {
    const { dataset, windowWidth } = viewport;

    if (dataset.volume === undefined) {
      throw new Error('Volume undefined');
    }

    const renderingProperties = getRenderingProperties(viewport);

    if (renderingProperties === undefined) {
      return;
    }

    if (this.lut === undefined || this.lut.windowWidth !== windowWidth) {
      this.lut = {
        colors: Int32Array.from(
          getVOILUT(viewport).table,
          ([r, g, b]) => r | (g << 8) | (b << 16),
        ),
        windowWidth,
      };
    }

    this.context.fillStyle = 'black';
    this.context.fillRect(0, 0, viewport.width, viewport.height);

    if (viewport.is3D()) {
      await this.render3DImagePixels(viewport, renderingProperties);
    } else {
      const renderMPRPixels = () =>
        this.renderMPRPixels(viewport, renderingProperties);

      if (viewport.viewType === 'oblique') {
        this.renderVolumeBox(viewport, renderMPRPixels);
      } else {
        renderMPRPixels();
      }
    }
  }

  /**
   * Returns the pixel of the first voxel above the target value, darker as it
   * gets further. All the coordinates are in the voxel space.
   */
  private castRay(
    { frames, volume }: Dataset,
    start: number[],
    step: number[],
    targetValue: number,
    leftLimit: number,
    rightLimit: number,
  ): number {
    const { dimensionsVoxels } = volume!;
    let first = 0;
    let last = dimensionsVoxels[1] - 1;

    // Skips the steps outside the volume
    for (let axis = 0; axis < 3; axis++) {
      const a = (-1 - start[axis]) / step[axis];
      const b = (dimensionsVoxels[axis] - start[axis]) / step[axis];

      first = Math.max(first, Math.ceil(Math.min(a, b)));
      last = Math.min(last, Math.floor(Math.max(a, b)));
    }

    let x = start[0] + step[0] * first;
    let y = start[1] + step[1] * first;
    let z = start[2] + step[2] * first;

    for (let i = first; i <= last; i++) {
      const rawValue = getRawValue(frames, x, y, z);

      if (rawValue > targetValue) {
        const alpha = Math.round(
          255 / Math.max((i * i) / dimensionsVoxels[2] / 100, 1),
        );
        return this.getPixelValue(leftLimit, rightLimit, rawValue, alpha);
      }
      x += step[0];
      y += step[1];
      z += step[2];
    }

    return 0;
  }

  private getPixelValue(
    leftLimit: number,
    rightLimit: number,
    rawValue: number,
    alpha = 255,
  ): number {
    if (rawValue === OUTSIDE_VOLUME) {
      return 0;
    }

    const color =
      this.lut!.colors[
        Math.max(Math.min(rawValue - leftLimit, rightLimit - leftLimit - 1), 0)
      ];

    return color | (alpha << 24);
  }

  private async render3DImagePixels(
    viewport: Viewport,
    renderingProperties: RenderingProperties,
  ): Promise<void> {
    const {
      boundedViewportSpace,
      imageSpace,
      leftLimit,
      rightLimit,
      viewportSpace,
    } = renderingProperties;

    let displayWidth = Math.floor(imageSpace.displayWidth);
    let displayHeight = Math.floor(imageSpace.displayHeight);

    // We need both displayWidth and displayHeight to be divisible by 2 so their
    // product is divisible by 4.
    if (displayWidth % 2 > 0) {
      displayWidth += 1;
    }
    if (displayHeight % 2 > 0) {
      displayHeight += 1;
    }

    const draftImageData32 = new Uint32Array(
      (displayWidth * displayHeight) / 4,
    );
    const imageData32 = new Uint32Array(displayWidth * displayHeight);

    const { camera, dataset } = viewport;
    const volume = dataset.volume!;
    const direction = camera.getDirection();
    const rayStep = toVoxelSpace(
      volume,
      V(direction).scale(V(volume.voxelSpacing).mul(direction).norm()),
    );
    const { origin, xStep, yStep } = getPixelGrid(
      viewport,
      viewportSpace,
      imageSpace.displayX0,
      imageSpace.displayY0,
    );
    const targetRatio = viewport.viewType === 'bones' ? 1.1 : 100;
    const targetValue = leftLimit + (rightLimit - leftLimit) / targetRatio;

    const offsets = [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1],
    ];

    let draftDataIndex = 0;

    for (const [offsetX, offsetY] of offsets) {
      let dataIndex = offsetY * displayWidth + offsetX;

      for (let row = offsetY; row < displayHeight; row += 2) {
        for (let column = offsetX; column < displayWidth; column += 2) {
          const pixelValue = this.castRay(
            dataset,
            origin.map((c, i) => c + xStep[i] * column + yStep[i] * row),
            rayStep,
            targetValue,
            leftLimit,
            rightLimit,
          );

          if (offsetX === 0 && offsetY === 0) {
            draftImageData32[draftDataIndex++] = pixelValue;
          }

          imageData32[dataIndex] = pixelValue;
          dataIndex += 2;
        }
        dataIndex += displayWidth;
      }

      if (offsetX === 0 && offsetY === 0) {
        drawImageData(
          draftImageData32,
          this.context,
          this.renderingContext,
          displayWidth / 2,
          displayHeight / 2,
          boundedViewportSpace,
        );

        if (viewport.draft) {
          return;
        }

        await new Promise((resolve) => {
          setTimeout(resolve, 0);
        }); // Empty the event queue to force drawing
      }
    }
    this.context.clearRect(
      0,
      0,
      this.context.canvas.width,
      this.context.canvas.height,
    );
    drawImageData(
      imageData32,
      this.context,
      this.renderingContext,
      displayWidth,
      displayHeight,
      boundedViewportSpace,
    );
  }

  private renderMPRPixels(
    viewport: Viewport,
    renderingProperties: RenderingProperties,
  ): void {
    const {
      boundedViewportSpace,
      imageSpace,
      leftLimit,
      rightLimit,
      viewportSpace,
    } = renderingProperties;
    const { frames } = viewport.dataset;
    const { displayHeight, displayWidth } = imageSpace;
    const { imageHeight, imageWidth } = boundedViewportSpace;

    // Renders the pixels of the image or those of the viewport, whichever are fewer
    const isImageSmaller =
      displayWidth * displayHeight <= imageWidth * imageHeight;
    const width = Math.floor(isImageSmaller ? displayWidth : imageWidth);
    const height = Math.floor(isImageSmaller ? displayHeight : imageHeight);

    const { origin, xStep, yStep } = isImageSmaller
      ? getPixelGrid(
          viewport,
          viewportSpace,
          imageSpace.displayX0,
          imageSpace.displayY0,
        )
      : getPixelGrid(
          viewport,
          viewportSpace,
          boundedViewportSpace.imageX0 - viewportSpace.imageX0,
          boundedViewportSpace.imageY0 - viewportSpace.imageY0,
          displayWidth / width,
          displayHeight / height,
        );

    const imageData32 = new Uint32Array(width * height);
    let dataIndex = 0;

    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const rawValue = getRawValue(
          frames,
          origin[0] + xStep[0] * column + yStep[0] * row,
          origin[1] + xStep[1] * column + yStep[1] * row,
          origin[2] + xStep[2] * column + yStep[2] * row,
        );
        imageData32[dataIndex++] = this.getPixelValue(
          leftLimit,
          rightLimit,
          rawValue,
        );
      }
    }

    drawImageData(
      imageData32,
      this.context,
      this.renderingContext,
      width,
      height,
      boundedViewportSpace,
    );
  }

  private renderVolumeBox(viewport: Viewport, render: () => unknown): void {
    const { linesBehindImage, linesInFrontOfImage, points } =
      computeVolumeBox(viewport);

    for (const line of linesBehindImage) {
      drawLine(this.context, line, BOX_STYLE_LINES_BEHIND, BOX_LINE_WIDTH);
    }

    render();

    for (const line of linesInFrontOfImage) {
      drawLine(this.context, line, BOX_STYLE_LINES_FRONT, BOX_LINE_WIDTH);
    }

    for (const point of points) {
      drawPoint(this.context, point, BOX_STYLE_POINTS, BOX_POINT_RADIUS);
    }
  }
}

/**
 * Returns the voxel coordinates of the first pixel to render, and what to add
 * to them to move to the next column or row of pixels.
 */
function getPixelGrid(
  viewport: Viewport,
  { imageX0, imageY0 }: ViewportSpaceCoordinates,
  firstColumn: number,
  firstRow: number,
  xScale = 1,
  yScale = 1,
): { origin: number[]; xStep: number[]; yStep: number[] } {
  const { dataset } = viewport;
  const volume = dataset.volume!;
  const [xAxis, yAxis] = getImageWorldBasis(viewport);
  const xStep = toVoxelSpace(volume, V(xAxis).scale(xScale));
  const yStep = toVoxelSpace(volume, V(yAxis).scale(yScale));
  const imageOrigin = changePointSpace(
    [imageX0, imageY0, 0],
    viewport,
    dataset,
  );
  const origin = V(
    toVoxelSpace(volume, V(imageOrigin).sub(volume.firstVoxelCenter)),
  )
    .add(V(xStep).scale(firstColumn))
    .add(V(yStep).scale(firstRow))
    // Prevents rounding errors from moving pixels to the neighbouring voxels
    // when they are aligned
    .smooth();

  return { origin, xStep, yStep };
}

function getRawValue(frames: Frame[], x: number, y: number, z: number): number {
  const index = Math.round(z);

  if (index < 0 || index >= frames.length) {
    return OUTSIDE_VOLUME;
  }

  const { columns, pixelData, rescaleIntercept, rescaleSlope, rows } =
    frames[index];
  const i = x | 0;
  const j = y | 0;

  if (pixelData === undefined || i < 0 || i >= columns || j < 0 || j >= rows) {
    return OUTSIDE_VOLUME;
  }
  return pixelData[j * columns + i] * rescaleSlope + rescaleIntercept;
}

/** Converts a vector, or a point relative to the first voxel. */
function toVoxelSpace(
  { orientation, voxelSpacing }: Volume,
  vector: number[],
): number[] {
  const scaled = V(vector.map((c, i) => c / voxelSpacing[i]));
  return orientation.map((axis) => scaled.dot(axis));
}
