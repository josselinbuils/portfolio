import { Model } from './Model';

export enum PixelRepresentation {
  Unsigned = 0,
  Signed = 1,
}

export type PhotometricInterpretation = 'MONOCHROME1' | 'MONOCHROME2';

const MANDATORY_FIELDS: readonly (keyof DicomFrame)[] = [
  'bitsAllocated',
  'columns',
  'photometricInterpretation',
  'pixelData',
  'pixelRepresentation',
  'rows',
  'sopInstanceUID',
];

export class DicomFrame extends Model {
  declare bitsAllocated: number;
  declare columns: number;
  declare imageOrientation?: number[][];
  declare imagePosition?: number[];
  declare modality?: string;
  declare patientName?: string;
  declare photometricInterpretation: PhotometricInterpretation;
  declare pixelData?: Uint8Array;
  declare pixelRepresentation: PixelRepresentation;
  declare pixelSpacing?: number[];
  declare rescaleIntercept?: number;
  declare rescaleSlope?: number;
  declare rows: number;
  declare sliceLocation?: number;
  declare sopInstanceUID: string;
  declare spacingBetweenSlices?: number;
  declare windowCenter?: number;
  declare windowWidth?: number;

  constructor(config: object) {
    super();
    super.fillProperties(config);
    super.checkMandatoryFieldsPresence(MANDATORY_FIELDS);
  }
}
