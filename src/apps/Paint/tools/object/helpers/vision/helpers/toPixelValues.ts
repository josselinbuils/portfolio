const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** Lays an image out as the models expect it, padded at the end. */
export function toPixelValues(
  { data, height, width }: ImageData,
  paddedWidth = width,
  paddedHeight = height,
): Float32Array {
  const values = new Float32Array(3 * paddedWidth * paddedHeight);

  for (let channel = 0; channel < 3; channel++) {
    for (let y = 0; y < height; y++) {
      const start = (channel * paddedHeight + y) * paddedWidth;

      for (let x = 0; x < width; x++) {
        const value = data[(y * width + x) * 4 + channel] / 255;

        values[start + x] = (value - MEAN[channel]) / STD[channel];
      }
    }
  }
  return values;
}
