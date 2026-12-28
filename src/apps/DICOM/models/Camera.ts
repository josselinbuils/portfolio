import { VIEW_TYPES_3D } from '../constants';
import { type CoordinateSpace } from '../interfaces/CoordinateSpace';
import { type ViewType } from '../interfaces/ViewType';
import { V } from '../utils/math/Vector';
import { type Frame } from './Frame';
import { Renderable } from './Renderable';
import { type Volume } from './Volume';

const MANDATORY_FIELDS: readonly (keyof Camera)[] = [
  'baseFieldOfView',
  'eyePoint',
  'fieldOfView',
  'lookPoint',
  'upVector',
];

/** The plane of the cut is horizontal, hence hidden from the front. */
const CUT_ELEVATION = Math.PI / 6;
const DEFAULT_VIEWPORT_FIELD_OF_VIEW_FACTOR = 1.2;
/** From the axial plane, around the X then the Y axis. */
const OBLIQUE_TILTS = [Math.PI / 9, Math.PI / 26];

export class Camera extends Renderable implements CoordinateSpace {
  /** Width over height of what the field of view shows at first. */
  aspectRatio = 0;
  declare baseFieldOfView: number; // Volume size along the vertical axis of the camera
  declare eyePoint: number[];
  /** In mm, see Viewport.getPixelSize() */
  declare fieldOfView: number;
  declare lookPoint: number[];
  declare upVector: number[];

  declare private basis?: number[][];
  declare private direction?: number[];

  constructor(config: Partial<Camera>) {
    super();
    super.fillProperties(config);
    super.checkMandatoryFieldsPresence(MANDATORY_FIELDS);
    super.decorateProperties();
    this.onUpdate.subscribe(() => {
      delete this.basis;
      delete this.direction;
    });
  }

  static fromFrame(frame: Frame): Camera {
    const { dimensionsMm, imageCenter, imageNormal, imageOrientation } = frame;

    const baseFieldOfView = dimensionsMm[1];
    const fieldOfView = baseFieldOfView * DEFAULT_VIEWPORT_FIELD_OF_VIEW_FACTOR;
    const lookPoint = imageCenter.slice();
    const eyePoint = V(lookPoint).sub(imageNormal);
    // Frame vertical axis is inverted compared to axial view
    const upVector = V(imageOrientation[1]).neg();

    return new Camera({
      aspectRatio: dimensionsMm[0] / fieldOfView,
      baseFieldOfView,
      eyePoint,
      fieldOfView,
      lookPoint,
      upVector,
    });
  }

  static fromVolume(volume: Volume, viewType: ViewType): Camera {
    let direction: number[];
    let upVector: number[];

    switch (viewType) {
      case 'axial':
        direction = [0, 0, 1];
        upVector = [0, -1, 0];
        break;

      case 'cut':
        direction = [0, Math.cos(CUT_ELEVATION), -Math.sin(CUT_ELEVATION)];
        upVector = [0, Math.sin(CUT_ELEVATION), Math.cos(CUT_ELEVATION)];
        break;

      case 'native':
        throw new Error(`No default camera for this view type: ${viewType}`);

      case 'oblique': {
        const [cosX, cosY] = OBLIQUE_TILTS.map(Math.cos);
        const [sinX, sinY] = OBLIQUE_TILTS.map(Math.sin);
        direction = [cosX * sinY, sinX, cosX * cosY];
        upVector = [sinX * sinY, -cosX, sinX * cosY];
        break;
      }

      case 'sagittal':
        direction = [-1, 0, 0];
        upVector = [0, 0, 1];
        break;

      default:
        direction = [0, 1, 0];
        upVector = [0, 0, 1];
    }

    const baseFieldOfView = volume.getOrientedDimensionMm(upVector);
    // The corners of the volume are far from an oblique slice through its center
    const [visibleWidth, visibleHeight] = (
      viewType === 'oblique'
        ? [
            [1, 0, 0],
            [0, 1, 0],
          ]
        : [V(upVector).cross(direction), upVector]
    ).map((axis) => volume.getOrientedDimensionMm(axis));
    const fieldOfView = visibleHeight * DEFAULT_VIEWPORT_FIELD_OF_VIEW_FACTOR;
    let lookPoint = volume.center;

    if (VIEW_TYPES_3D.includes(viewType)) {
      const correctionVector = V(direction).scale(
        -volume.getOrientedDimensionMm(direction) / 2,
      );
      lookPoint = V(lookPoint).add(correctionVector).smooth();
    }

    const eyePoint = V(lookPoint).sub(direction);

    return new Camera({
      aspectRatio: visibleWidth / fieldOfView,
      baseFieldOfView,
      eyePoint,
      fieldOfView,
      lookPoint,
      upVector,
    });
  }

  getDirection(): number[] {
    if (this.direction === undefined) {
      this.direction = V(this.lookPoint).sub(this.eyePoint).normalize();
    }
    return this.direction;
  }

  /*
   * LPS
   *    ------> x
   *   /|
   *  / |
   * z  y
   */
  getWorldBasis(): number[][] {
    if (this.basis === undefined) {
      const y = V(this.upVector).neg().normalize();
      const z = this.getDirection();
      const x = V(y).cross(z).normalize();
      this.basis = [x, y, z];
    }
    return this.basis;
  }

  getWorldOrigin(): number[] {
    return this.eyePoint;
  }
}
