import { Subject } from '@josselinbuils/utils/Subject';

import { type CoordinateSpace } from '../interfaces/CoordinateSpace';
import { type Measure } from '../interfaces/Measure';
import { computeFrames } from '../utils/computeFrames';
import { computeSharedProperties } from '../utils/computeSharedProperties';
import { computeVolume } from '../utils/computeVolume';
import { V } from '../utils/math/Vector';
import { type DicomFrame } from './DicomFrame';
import { type Frame } from './Frame';
import { Model } from './Model';
import { type Viewport } from './Viewport';
import { type Volume } from './Volume';

const MANDATORY_FIELDS: readonly (keyof Dataset)[] = ['frames', 'voxelSpacing'];

export class Dataset extends Model implements CoordinateSpace {
  declare frames: Frame[];
  /** Whether a contrast product shows the vessels, once the volume is analyzed. */
  hasContrast = false;
  declare is3D: boolean;
  /** The one to go back to from a slice. */
  declare last3DViewport?: Viewport;
  /** What the slices share, kept while a 3D view is open. */
  declare lastSliceProperties?: Partial<Viewport>;
  measures: Measure[] = [];
  declare name: string;
  readonly onContrastUpdate = new Subject<void>();
  readonly onMeasuresUpdate = new Subject<void>();
  declare selectedMeasure?: Measure;
  declare volume?: Volume;

  // Shared properties (needed in both 2D/3D)
  declare voxelSpacing: number[];

  constructor(config: Partial<Dataset>) {
    super();
    super.fillProperties(config);
    super.checkMandatoryFieldsPresence(MANDATORY_FIELDS);
    this.is3D = this.volume !== undefined;
  }

  static create(name: string, dicomFrames: DicomFrame[]): Dataset {
    const frames = computeFrames(dicomFrames);
    const sharedProperties = computeSharedProperties(frames);
    const volume = computeVolume(frames, sharedProperties);
    return new Dataset({ frames, name, ...sharedProperties, volume });
  }

  destroy(): void {
    this.frames.forEach((frame) => delete frame.pixelData);
  }

  findClosestFrame(point: number[]): Frame {
    const { imageNormal, imagePosition, spacingBetweenSlices } = this.frames[0];
    const index = Math.round(
      V(point).sub(imagePosition).dot(imageNormal) / spacingBetweenSlices,
    );

    if (index < 0 || index >= this.frames.length) {
      const formattedPoint = JSON.stringify(
        point.map((c) => Math.round(c * 1000) / 1000),
      );
      throw new Error(
        `Unable to find a frame on which the point ${formattedPoint} is`,
      );
    }

    return this.frames[index];
  }

  getLimitsAlongAxe(axe: number[]): {
    max: { point: number[]; positionOnAxe: number };
    min: { point: number[]; positionOnAxe: number };
  } {
    let maxPoint: number[] | undefined;
    let minPoint: number[] | undefined;
    let maxPositionOnAxe: number | undefined;
    let minPositionOnAxe: number | undefined;

    if (this.is3D) {
      if (this.volume === undefined) {
        throw new Error('Volume undefined');
      }

      maxPositionOnAxe = -Number.MAX_SAFE_INTEGER;
      minPositionOnAxe = Number.MAX_SAFE_INTEGER;

      for (const corner of Object.values(this.volume.corners)) {
        const positionAlongAxe = V(corner).dot(axe);

        if (positionAlongAxe > maxPositionOnAxe) {
          maxPoint = corner.slice();
          maxPositionOnAxe = positionAlongAxe;
        }
        if (positionAlongAxe < minPositionOnAxe) {
          minPoint = corner.slice();
          minPositionOnAxe = positionAlongAxe;
        }
      }
    } else {
      const firstFrame = this.frames[0];
      const lastFrame = this.frames[this.frames.length - 1];

      maxPoint = lastFrame.imagePosition;
      maxPositionOnAxe = V(maxPoint).dot(axe);

      minPoint = firstFrame.imagePosition;
      minPositionOnAxe = V(minPoint).dot(axe);
    }

    return {
      max: {
        point: maxPoint as number[],
        positionOnAxe: maxPositionOnAxe,
      },
      min: {
        point: minPoint as number[],
        positionOnAxe: minPositionOnAxe,
      },
    };
  }

  getWorldBasis(): number[][] {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }

  getWorldOrigin(): number[] {
    return [0, 0, 0];
  }

  removeSelectedMeasure(): void {
    this.measures = this.measures.filter(
      (measure) => measure !== this.selectedMeasure,
    );
    this.selectMeasure(undefined);
  }

  /** Adds it when it is a new one. */
  selectMeasure(measure: Measure | undefined): void {
    if (measure !== undefined && !this.measures.includes(measure)) {
      this.measures.push(measure);
    }
    this.selectedMeasure = measure;
    this.onMeasuresUpdate.next();
  }

  setHasContrast(hasContrast: boolean): void {
    this.hasContrast = hasContrast;
    this.onContrastUpdate.next();
  }
}
