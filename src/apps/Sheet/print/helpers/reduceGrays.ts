const OPAQUE = 0xff_00_00_00;
/** From a level to the red, green and blue of a gray. */
const GRAY = 0x01_01_01;
/** Between two of the 16 shades that stay. */
const STEP = 17;

const shades = Uint32Array.from(
  { length: 256 },
  (_, level) => OPAQUE + Math.round(level / STEP) * STEP * GRAY,
);

/**
 * Leaves fewer shades on the edges of the letters, which cannot be seen at the size of the pixels
 * of a page and makes its picture a third lighter. The fills keep their color.
 */
export function reduceGrays(context: CanvasRenderingContext2D): void {
  const { height, width } = context.canvas;
  const image = context.getImageData(0, 0, width, height);

  reducePixels(new Uint32Array(image.data.buffer));
  context.putImageData(image, 0, 0);
}

export function reducePixels(pixels: Uint32Array): void {
  let previous = 0;

  for (let index = 0; index < pixels.length; index++) {
    const pixel = pixels[index];
    const level = pixel & 0xff;

    if (
      level !== 0xff &&
      pixel !== previous &&
      pixel !== pixels[index + 1] &&
      pixel === OPAQUE + level * GRAY
    ) {
      pixels[index] = shades[level];
    }
    previous = pixel;
  }
}
