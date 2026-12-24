import dicomParser, { type DataSet, type Element } from 'dicom-parser';

import { extendError } from '@/platform/utils/extendError';

import { type File } from '../interfaces/File';
import { DicomFrame } from '../models/DicomFrame';

type Windowing = {
  windowCenter: number;
  windowWidth: number;
};

export function decodeFrames(files: File[]): DicomFrame[] {
  let frames: DicomFrame[];

  if (files.length === 1) {
    frames = loadInstance(files[0]);
  } else if (files.length > 0) {
    frames = files.flatMap((file) => loadInstance(file));

    frames = frames.every((frame) => frame.sliceLocation !== undefined)
      ? frames.sort((a, b) =>
          (a.sliceLocation as number) > (b.sliceLocation as number) ? 1 : -1,
        )
      : frames.sort((a, b) =>
          (a.imagePosition as number[])[2] > (b.imagePosition as number[])[2]
            ? 1
            : -1,
        );
  } else {
    throw new Error('No file to load');
  }

  return frames;
}

function findWindowingInFunctionalGroup(
  functionalGroup: Element | undefined,
  index = 0,
): undefined | Windowing {
  const voiLUT = functionalGroup?.items?.at(index)?.dataSet?.elements.x00289132;
  const dataset = voiLUT?.items?.at(0)?.dataSet;
  const windowCenter = dataset?.intString('x00281050');
  const windowWidth = dataset?.intString('x00281051');

  return windowCenter !== undefined && windowWidth !== undefined
    ? { windowCenter, windowWidth }
    : undefined;
}

function floatStringsToArray(
  parsedFile: DataSet,
  tag: string,
  slice?: number,
): number[] | number[][] | undefined {
  const nbValues = parsedFile.numStringValues(tag);

  if (nbValues !== undefined && nbValues > 0) {
    const array: number[] = [];

    for (let i = 0; i < nbValues; i++) {
      array.push(parsedFile.floatString(tag, i) as number);
    }

    if (slice !== undefined) {
      const slicedArray: number[][] = [];

      for (let j = 0; j < array.length; j += slice) {
        slicedArray.push(array.slice(j, j + slice));
      }
      return slicedArray;
    }

    return array;
  }

  return undefined;
}

function loadInstance(file: File): DicomFrame[] {
  try {
    const dicomData = new Uint8Array(file.content);
    const parsedFile = dicomParser.parseDicom(dicomData);

    /**
     * DICOM fields
     */
    const instance: Record<string, unknown> = {
      bitsAllocated: parsedFile.uint16('x00280100'),
      columns: parsedFile.uint16('x00280011'),
      imageOrientation: floatStringsToArray(parsedFile, 'x00200037', 3),
      imagePosition: floatStringsToArray(parsedFile, 'x00200032'),
      modality: parsedFile.string('x00080060'),
      patientName: parsedFile.string('x00100010'),
      photometricInterpretation: parsedFile.string('x00280004'),
      pixelRepresentation: parsedFile.uint16('x00280103'),
      pixelSpacing: floatStringsToArray(parsedFile, 'x00280030'),
      rescaleIntercept: parsedFile.intString('x00281052'),
      rescaleSlope: parsedFile.floatString('x00281053'),
      rows: parsedFile.uint16('x00280010'),
      sliceLocation: parsedFile.floatString('x00201041'),
      sopInstanceUID: parsedFile.string('x00080018'),
      spacingBetweenSlices: parsedFile.floatString('x00180088'),
      windowCenter: parsedFile.intString('x00281050'),
      windowWidth: parsedFile.intString('x00281051'),
    };

    const numberOfFrames = parsedFile.intString('x00280008');
    const pixelDataElement = parsedFile.elements.x7fe00010;
    const pixelData: Uint8Array = dicomParser.sharedCopy(
      dicomData,
      pixelDataElement.dataOffset,
      pixelDataElement.length,
    ) as Uint8Array;

    const frames: DicomFrame[] = [];

    if (numberOfFrames && Number.isInteger(numberOfFrames)) {
      const frameLength = pixelData.length / numberOfFrames;

      if (!Number.isInteger(frameLength)) {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error(`frameLength shall be an integer: ${frameLength}`);
      }

      const sharedWindowing = findWindowingInFunctionalGroup(
        parsedFile.elements.x52009229,
      );

      if (sharedWindowing !== undefined) {
        instance.windowCenter = sharedWindowing.windowCenter;
        instance.windowWidth = sharedWindowing.windowWidth;
      }

      for (let i = 0; i < numberOfFrames; i++) {
        const frame = JSON.parse(JSON.stringify(instance)) as Record<
          string,
          unknown
        >;
        const byteOffset =
          pixelData.byteOffset + frameLength * pixelData.BYTES_PER_ELEMENT * i;

        frame.pixelData = new Uint8Array(
          pixelData.buffer,
          byteOffset,
          frameLength,
        );

        if (sharedWindowing === undefined) {
          const frameWindowing = findWindowingInFunctionalGroup(
            parsedFile.elements.x52009230,
            i,
          );

          if (frameWindowing !== undefined) {
            frame.windowCenter = frameWindowing.windowCenter;
            frame.windowWidth = frameWindowing.windowWidth;
          }
        }

        frames.push(new DicomFrame(frame));
      }
    } else {
      instance.pixelData = pixelData;
      frames.push(new DicomFrame(instance));
    }

    return frames;
  } catch (error: unknown) {
    throw extendError(
      `Unable to load DICOM instance from "${file.name}"`,
      error,
    );
  }
}
