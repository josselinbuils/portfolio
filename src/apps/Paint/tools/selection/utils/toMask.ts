import { getCanvasContext } from '../../../utils/getCanvasContext';

/** Returns the opacity of each pixel. */
export function toMask(canvas: HTMLCanvasElement): Uint8Array {
  const { height, width } = canvas;
  const { data } = getCanvasContext(canvas).getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);

  for (let i = 0; i < mask.length; i++) {
    mask[i] = data[i * 4 + 3];
  }
  return mask;
}
