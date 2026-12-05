import {
  type DicomFrame,
  type PhotometricInterpretation,
  type PixelRepresentation,
} from './DicomFrame';
import { Model } from './Model';

const MANDATORY_FIELDS: readonly (keyof Frame)[] = [
  'dicom',
  'dimensionsMm',
  'id',
  'imageCenter',
  'imageNormal',
  'bitsAllocated',
  'columns',
  'imageOrientation',
  'imagePosition',
  'photometricInterpretation',
  'pixelData',
  'pixelRepresentation',
  'pixelSpacing',
  'rows',
  'sliceLocation',
  'sopInstanceUID',
  'spacingBetweenSlices',
];

export class Frame extends Model {
  /**
   * DICOM (filled with computed/default values if necessary)
   */
  declare bitsAllocated: number;
  declare bodyMask?: Uint8Array;
  declare columns: number;
  /**
   * Computed
   */
  declare dicom: DicomFrame;
  declare dimensionsMm: number[];

  declare id: string;
  declare imageCenter: number[];
  declare imageNormal: number[];
  declare imageOrientation: number[][];
  declare imagePosition: number[];
  declare patientName?: string;
  declare photometricInterpretation: PhotometricInterpretation;
  declare pixelData?: Int16Array | Uint8Array;
  declare pixelRepresentation: PixelRepresentation;
  declare pixelSpacing: number[];
  rescaleIntercept = 0;
  rescaleSlope = 1;
  declare rows: number;
  declare sliceLocation: number;
  declare sopInstanceUID: string;
  declare spacingBetweenSlices: number;
  windowCenter = 30;
  windowWidth = 400;

  constructor(config: Record<string, any>) {
    super();
    super.fillProperties(config);
    super.checkMandatoryFieldsPresence(MANDATORY_FIELDS);
  }
}
