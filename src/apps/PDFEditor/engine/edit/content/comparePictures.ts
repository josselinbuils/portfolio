import { type Box } from '../../../types/Geometry';
import { type PagePicture } from '../../../types/Page';

type Picture = PagePicture<Uint8ClampedArray<ArrayBuffer>>;

/** Of a colour, between 0 and 255. Below, it comes from the rounding of the edges. */
const MIN_DIFFERENCE = 48;

/** Number of pixels that look different, outside of an area in points on demand. */
export function comparePictures(
  { height, pixels, scale, width }: Picture,
  { pixels: otherPixels }: Picture,
  ignoredArea?: Box,
): number {
  let count = 0;

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const index = (row * width + column) * 4;

      if (
        Math.max(
          Math.abs(pixels[index] - otherPixels[index]),
          Math.abs(pixels[index + 1] - otherPixels[index + 1]),
          Math.abs(pixels[index + 2] - otherPixels[index + 2]),
        ) >= MIN_DIFFERENCE &&
        !(
          ignoredArea &&
          column >= ignoredArea.x * scale &&
          column <= (ignoredArea.x + ignoredArea.width) * scale &&
          row >= ignoredArea.y * scale &&
          row <= (ignoredArea.y + ignoredArea.height) * scale
        )
      ) {
        count++;
      }
    }
  }
  return count;
}
