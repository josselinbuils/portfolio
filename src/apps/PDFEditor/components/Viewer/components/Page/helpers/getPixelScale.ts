import { type PageInfo } from '../../../../../types/Page';

/** Of the picture of a whole page, that takes 4 bytes for each. */
const PIXELS_MAX = 8_000_000;

/** Pixels of the screen for each point of a page, less when its picture would be too large. */
export function getPixelScale(
  { height, width }: PageInfo,
  scale: number,
): { isLimited: boolean; pixelScale: number } {
  const wantedScale = scale * devicePixelRatio;
  const scaleMax = Math.sqrt(PIXELS_MAX / (height * width));

  return {
    isLimited: wantedScale > scaleMax,
    pixelScale: Math.min(wantedScale, scaleMax),
  };
}
