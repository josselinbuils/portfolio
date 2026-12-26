import { getCanvasContext } from '../utils/getCanvasContext';

const WHITE = 0xffffffff;

export function isBlank(canvas: HTMLCanvasElement): boolean {
  const { height, width } = canvas;
  const { data } = getCanvasContext(canvas).getImageData(0, 0, width, height);

  return new Uint32Array(data.buffer).every((pixel) => pixel === WHITE);
}
