import { VIEW_TYPES_3D } from '../constants';
import { type CoordinateSpace } from '../interfaces/CoordinateSpace';
import { type LUTComponent } from '../interfaces/LUTComponent';
import { type RendererType } from '../interfaces/RendererType';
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
  draft = false;
  height = 0;
  lutComponents?: LUTComponent[] = undefined; // Value needed to be decorated by Renderable
  peeling = 0; // Transparency of the soft tissues in the tissues view, from 0 to 1
  declare rendererType: RendererType;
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

  static create(
    dataset: Dataset,
    viewType: ViewType,
    rendererType: RendererType,
  ): Viewport {
    const frame = dataset.frames[Math.floor(dataset.frames.length / 2)];
    const { windowCenter, windowWidth } = frame;

    const camera =
      viewType === 'native'
        ? Camera.fromFrame(frame)
        : Camera.fromVolume(dataset.volume as Volume, viewType);

    const lutComponents =
      viewType === 'skin'
        ? [
            { color: [255, 190, 180], end: 125, id: '0', start: -25 },
            { color: [255, 140, 130], end: 250, id: '1', start: 100 },
            { color: [255, 255, 255], end: 300, id: '2', start: 215 },
          ]
        : undefined;

    return new Viewport({
      camera,
      dataset,
      lutComponents,
      rendererType,
      viewType,
      windowCenter,
      windowWidth,
    });
  }

  clone(properties: Partial<Viewport>): Viewport {
    const {
      camera,
      dataset,
      height,
      lutComponents,
      peeling,
      rendererType,
      viewType,
      width,
      windowCenter,
      windowWidth,
    } = this;

    return new Viewport({
      camera,
      dataset,
      height,
      lutComponents,
      peeling,
      rendererType,
      viewType,
      width,
      windowCenter,
      windowWidth,
      ...properties,
    });
  }

  getImageZoom(): number {
    if (this.imageZoom === undefined) {
      const sliceHeight =
        this.viewType === 'native'
          ? this.dataset.findClosestFrame(this.camera.lookPoint).rows
          : Math.abs(
              V((this.dataset.volume as Volume).dimensionsVoxels).dot(
                this.camera.upVector,
              ),
            );

      this.imageZoom =
        ((this.height / sliceHeight) * this.camera.baseFieldOfView) /
        this.camera.fieldOfView;
    }
    return this.imageZoom;
  }

  getWorldBasis(): number[][] {
    if (this.basis === undefined) {
      const cameraBasis = this.camera.getWorldBasis();
      const pixelHeightMm = this.camera.fieldOfView / this.height;

      this.basis = [
        V(cameraBasis[0]).scale(1 / pixelHeightMm),
        V(cameraBasis[1]).scale(1 / pixelHeightMm),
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

      this.origin = V(this.camera.getWorldOrigin())
        .add(
          V(cameraBasis[0]).scale(
            ((-this.camera.fieldOfView / this.height) * this.width) / 2,
          ),
        )
        .add(V(cameraBasis[1]).scale(-this.camera.fieldOfView / 2))
        .add(direction);
    }
    return this.origin;
  }

  is3D() {
    return VIEW_TYPES_3D.includes(this.viewType);
  }
}
