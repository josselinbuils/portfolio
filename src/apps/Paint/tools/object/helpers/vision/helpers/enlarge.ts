import { type InferenceSession, Tensor } from 'onnxruntime-web/webgpu';

type Split = { length: number; starts: number[] };

/** The model only knows opaque images: the transparency goes through it as a grey one. */
const ALPHA = [3, 3, 3];
const COLORS = [0, 1, 2];
const CONTEXT = 24; // pixels that a tile reads around the ones it draws
const MIN_ALPHA = 8; // under it, a canvas does not keep the color precisely
const TILE_SIZE = 256;

/** Doubles the size of an image, and changes its hidden colors in place. */
export async function enlarge(
  session: InferenceSession,
  image: ImageData,
  onProgress: (ratio: number) => void,
): Promise<ImageData> {
  const { data, height, width } = image;
  const enlarged = new ImageData(width * 2, height * 2);
  const columns = split(width);
  const rows = split(height);
  const isOpaque = data.every((value, index) => index % 4 < 3 || value === 255);
  const passes = isOpaque ? [COLORS] : [COLORS, ALPHA];
  const count = passes.length * columns.starts.length * rows.starts.length;
  let done = 0;

  enlarged.data.fill(255);
  spreadColors(image);

  for (const channels of passes) {
    for (const y of rows.starts) {
      for (const x of columns.starts) {
        const { output } = await session.run({
          input: new Tensor(
            'float32',
            readTile(image, channels, x, y, columns.length, rows.length),
            [1, 3, rows.length, columns.length],
          ),
        });

        drawTile(
          enlarged,
          channels,
          output.data as Float32Array,
          x * 2,
          y * 2,
          columns.length * 2,
          rows.length * 2,
        );
        done++;
        onProgress(done / count);
      }
    }
  }
  return enlarged;
}

/** Draws a tile, except its context when it has neighbors. */
function drawTile(
  { data, height, width }: ImageData,
  channels: number[],
  tile: Float32Array,
  left: number,
  top: number,
  tileWidth: number,
  tileHeight: number,
): void {
  const size = tileWidth * tileHeight;
  const margin = CONTEXT * 2;
  const startX = left > 0 ? margin : 0;
  const startY = top > 0 ? margin : 0;
  const endX = tileWidth - (left + tileWidth < width ? margin : 0);
  const endY = tileHeight - (top + tileHeight < height ? margin : 0);

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const from = y * tileWidth + x;
      const to = ((top + y) * width + left + x) * 4;

      channels.forEach((channel, index) => {
        data[to + channel] = tile[from + size * index];
      });
    }
  }
}

function readTile(
  { data, width }: ImageData,
  channels: number[],
  left: number,
  top: number,
  tileWidth: number,
  tileHeight: number,
): Float32Array {
  const size = tileWidth * tileHeight;
  const tile = new Float32Array(size * 3);

  for (let i = 0; i < size; i++) {
    const x = left + (i % tileWidth);
    const y = top + Math.floor(i / tileWidth);
    const from = (y * width + x) * 4;

    channels.forEach((channel, index) => {
      tile[i + size * index] = data[from + channel];
    });
  }
  return tile;
}

/** Covers a side with tiles of the same length, which share their context. */
function split(size: number): Split {
  const shared = CONTEXT * 2;
  const count = Math.max(1, Math.ceil((size - shared) / (TILE_SIZE - shared)));
  const step = Math.ceil((size - shared) / count);
  const length = Math.min(size, step + shared);

  return {
    length,
    starts: Array.from({ length: count }, (_, i) =>
      Math.min(i * step, size - length),
    ),
  };
}

/**
 * Gives the transparent pixels the color of the nearest visible one, so that
 * the edges do not take the color hidden behind the transparency.
 */
function spreadColors({ data, height, width }: ImageData): void {
  const size = width * height;
  const queue = new Uint32Array(size);
  const seen = new Uint8Array(size);
  let end = 0;

  function visit(pixel: number, from: number): void {
    if (!seen[pixel]) {
      data.copyWithin(pixel * 4, from * 4, from * 4 + 3);
      queue[end++] = pixel;
      seen[pixel] = 1;
    }
  }

  for (let i = 0; i < size; i++) {
    if (data[i * 4 + 3] >= MIN_ALPHA) {
      visit(i, i);
    }
  }

  for (let start = 0; start < end; start++) {
    const pixel = queue[start];
    const x = pixel % width;

    if (x > 0) {
      visit(pixel - 1, pixel);
    }
    if (x < width - 1) {
      visit(pixel + 1, pixel);
    }
    if (pixel >= width) {
      visit(pixel - width, pixel);
    }
    if (pixel < size - width) {
      visit(pixel + width, pixel);
    }
  }
}
