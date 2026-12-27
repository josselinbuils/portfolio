import { getOrientation } from '../../../../utils/readPicture';
import { type Matrix } from '../../../core/geometry';

/** What puts upright a picture in the square from 0, 0 to 1, 1, by the number that a camera writes. */
const MATRICES: Record<number, Matrix> = {
  2: [-1, 0, 0, 1, 1, 0],
  3: [-1, 0, 0, -1, 1, 1],
  4: [1, 0, 0, -1, 0, 1],
  5: [0, 1, 1, 0, 0, 0],
  6: [0, 1, -1, 0, 1, 0],
  7: [0, -1, -1, 0, 1, 1],
  8: [0, -1, 1, 0, 0, 1],
};

/** Nothing for a picture that is already upright. */
export function getOrientationMatrix(jpeg: Uint8Array): Matrix | undefined {
  return MATRICES[
    getOrientation(
      new DataView(
        jpeg.buffer,
        jpeg.byteOffset,
        Math.min(jpeg.length, 1 << 16),
      ),
    )
  ];
}
