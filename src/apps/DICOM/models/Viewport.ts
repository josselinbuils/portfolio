import { DEPTHS, VIEW_TYPES_3D } from '../constants';
import { type CoordinateSpace } from '../interfaces/CoordinateSpace';
import { type LUTComponent } from '../interfaces/LUTComponent';
import { type ViewType } from '../interfaces/ViewType';
import { V } from '../utils/math/Vector';
import { Camera } from './Camera';
import { type Dataset } from './Dataset';
import { Renderable } from './Renderable';
import { type Volume } from './Volume';

const MANDATORY_FIELDS: readonly (keyof Viewport)[] = [
  'camera',
  'dataset',
  'viewType',
];
const SENSITIVE_FIELDS: readonly (keyof Viewport)[] = [
  'camera',
  'dataset',
  'height',
  'viewType',
  'width',
];

export class Viewport extends Renderable implements CoordinateSpace {
  declare camera: Camera;
  declare dataset: Dataset;
  depth = 0; // See DEPTHS
  height = 0; // In CSS pixels, like the width
  lutComponents?: LUTComponent[] = undefined; // Value needed to be decorated by Renderable
  pixelRatio = 1; // Pixels of the canvas per CSS pixel
  declare point?: number[]; // See getPoint()
  declare viewType: ViewType;
  width = 0;
  windowCenter = 30;
  windowWidth = 400;

  declare private basis?: number[][];
  declare private imageZoom?: number;
  declare private origin?: number[];

  constructor(config: Partial<Viewport>) {
    super();
    super.fillProperties(config);
    super.checkMandatoryFieldsPresence(MANDATORY_FIELDS);
    super.decorateProperties();
    this.onUpdate.subscribe((keyChanged) => {
      if (SENSITIVE_FIELDS.includes(keyChanged as keyof Viewport)) {
        delete this.basis;
        delete this.imageZoom;
        delete this.origin;
      }
    });
  }

  static create(dataset: Dataset, viewType: ViewType): Viewport {
    const frame = dataset.frames[Math.floor(dataset.frames.length / 2)];
    const { windowCenter, windowWidth } = frame;

    const camera =
      viewType === 'native'
        ? Camera.fromFrame(frame)
        : Camera.fromVolume(dataset.volume as Volume, viewType);

    return new Viewport({
      camera,
      dataset,
      depth: DEPTHS[viewType]?.defaultValue,
      viewType,
      windowCenter,
      windowWidth,
    });
  }

  clone(properties: Partial<Viewport>): Viewport {
    const {
      camera,
      dataset,
      depth,
      height,
      lutComponents,
      point,
      viewType,
      width,
      windowCenter,
      windowWidth,
    } = this;

    return new Viewport({
      camera,
      dataset,
      depth,
      height,
      lutComponents,
      point,
      viewType,
      width,
      windowCenter,
      windowWidth,
      ...properties,
    });
  }

  getImageZoom(): number {
    if (this.imageZoom === undefined) {
      const sliceHeight = this.showsFrame()
        ? this.dataset.findClosestFrame(this.camera.lookPoint).rows
        : (this.dataset.volume as Volume).getOrientedDimensionVoxels(
            this.camera.upVector,
          );

      this.imageZoom =
        this.camera.baseFieldOfView / sliceHeight / this.getPixelSize();
    }
    return this.imageZoom;
  }

  /**
   * In mm. The field of view is the height of the viewport, or more when it is
   * too narrow to show the whole width.
   */
  getPixelSize(): number {
    const { aspectRatio, fieldOfView } = this.camera;
    return fieldOfView * Math.max(1 / this.height, aspectRatio / this.width);
  }

  getWorldBasis(): number[][] {
    if (this.basis === undefined) {
      const cameraBasis = this.camera.getWorldBasis();
      const pixelSize = this.getPixelSize();

      this.basis = [
        V(cameraBasis[0]).scale(1 / pixelSize),
        V(cameraBasis[1]).scale(1 / pixelSize),
        cameraBasis[2],
      ];
    }
    return this.basis;
  }

  getWorldOrigin(): number[] {
    if (this.origin === undefined) {
      if (this.width === 0 || this.height === 0) {
        throw new Error(
          `Viewport has incorrect dimensions: ${this.width}x${this.height}`,
        );
      }

      const direction = this.camera.getDirection();
      const cameraBasis = this.camera.getWorldBasis();
      const pixelSize = this.getPixelSize();

      this.origin = V(this.camera.getWorldOrigin())
        .add(V(cameraBasis[0]).scale((-pixelSize * this.width) / 2))
        .add(V(cameraBasis[1]).scale((-pixelSize * this.height) / 2))
        .add(direction);
    }
    return this.origin;
  }

  is3D() {
    return VIEW_TYPES_3D.includes(this.viewType);
  }

  /** Whether a frame is shown as it is: a tilted native view crosses several. */
  showsFrame(): boolean {
    const { camera, dataset, viewType } = this;
    const [{ imageNormal, imageOrientation }] = dataset.frames;
    const [, y, z] = camera.getWorldBasis();

    return (
      viewType === 'native' &&
      (!dataset.is3D ||
        (V(y).angle(imageOrientation[1]) === 0 &&
          V(z).angle(imageNormal) === 0))
    );
  }
}
