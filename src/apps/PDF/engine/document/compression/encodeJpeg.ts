import { type EncodeJpeg } from './shrinkPicture';

export const encodeJpeg: EncodeJpeg = async (
  { height, pixels, width },
  quality,
) => {
  const canvas = new OffscreenCanvas(width, height);
  canvas
    .getContext('2d')
    ?.putImageData(new ImageData(pixels, width, height), 0, 0);
  const file = await canvas.convertToBlob({ quality, type: 'image/jpeg' });

  return new Uint8Array(await file.arrayBuffer());
};
