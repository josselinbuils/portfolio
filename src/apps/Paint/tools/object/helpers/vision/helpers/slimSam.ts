import { floodFill } from '../../../../selection/utils/floodFill';
import { type ObjectPoint } from '../../../useObjectStore';

const MASK_SIZE = 256;
const MASK_SCALE = 4; // input pixels per mask pixel
const INPUT_SIZE = MASK_SIZE * MASK_SCALE;
const MIN_HOLE_RATIO = 0.01; // of the object
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/**
 * Picks one of the proposed masks, given as logits. A single click often
 * designates a part and the whole: the largest mask is taken among those that
 * have about the best score. `scale` is the one of the encoded image.
 */
export function pickMask(
  masks: Float32Array,
  scores: Float32Array,
  points: ObjectPoint[],
  scale: number,
): Float32Array {
  const minScore = Math.max(...scores) - (points.length === 1 ? 0.115 : 0);
  const candidates = Array.from(scores, (_, i) =>
    masks.slice(i * MASK_SIZE ** 2, (i + 1) * MASK_SIZE ** 2),
  ).filter((_, i) => scores[i] >= minScore);

  return cleanMask(
    candidates.reduce((largest, mask) =>
      getArea(mask) > getArea(largest) ? mask : largest,
    ),
    points
      .filter(({ label }) => label === 1)
      .map(
        ({ x, y }) =>
          Math.floor((y * scale) / MASK_SCALE) * MASK_SIZE +
          Math.floor((x * scale) / MASK_SCALE),
      ),
  );
}

/** Lays the image out as the encoder expects it, padded at the end. */
export function toPixelValues({
  data,
  height,
  width,
}: ImageData): Float32Array {
  const values = new Float32Array(3 * INPUT_SIZE ** 2);

  for (let channel = 0; channel < 3; channel++) {
    for (let y = 0; y < height; y++) {
      const start = (channel * INPUT_SIZE + y) * INPUT_SIZE;

      for (let x = 0; x < width; x++) {
        const value = data[(y * width + x) * 4 + channel] / 255;

        values[start + x] = (value - MEAN[channel]) / STD[channel];
      }
    }
  }
  return values;
}

export function upscaleMask(
  logits: Float32Array,
  scale: number,
  width: number,
  height: number,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  const columns = Array.from({ length: width }, (_, x) => locate(x, scale));

  for (let y = 0; y < height; y++) {
    const row = locate(y, scale);
    const top = row.start * MASK_SIZE;
    const bottom = row.end * MASK_SIZE;

    for (let x = 0; x < width; x++) {
      const { end, ratio, start } = columns[x];
      const above = mix(logits[top + start], logits[top + end], ratio);
      const below = mix(logits[bottom + start], logits[bottom + end], ratio);

      if (mix(above, below, row.ratio) > 0) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

/** Drops the regions without a click and fills the specks of the other ones. */
function cleanMask(logits: Float32Array, clicks: number[]): Float32Array {
  const cleaned = logits.slice();
  const object = Uint8Array.from(logits, (logit) => (logit > 0 ? 1 : 0));
  const background = object.map((value) => 1 - value);
  const minArea = getArea(object) * MIN_HOLE_RATIO;
  const seen = new Uint8Array(object.length);

  // The clicks can be outside when there are several of them
  if (!clicks.some((click) => object[click])) {
    return logits;
  }

  for (let i = 0; i < seen.length; i++) {
    if (seen[i]) {
      continue;
    }

    const region = floodFill(
      object[i] ? object : background,
      i % MASK_SIZE,
      Math.floor(i / MASK_SIZE),
      MASK_SIZE,
      MASK_SIZE,
    );
    const isRight = object[i]
      ? clicks.some((click) => region[click])
      : getArea(region) >= minArea;

    for (let j = i; j < region.length; j++) {
      if (region[j]) {
        seen[j] = 1;
        cleaned[j] = isRight ? logits[j] : -logits[j];
      }
    }
  }
  return cleaned;
}

function getArea(mask: Float32Array | Uint8Array): number {
  let area = 0;

  for (const value of mask) {
    area += value > 0 ? 1 : 0;
  }
  return area;
}

/** Returns the two mask pixels around the center of a canvas pixel. */
function locate(
  position: number,
  scale: number,
): { end: number; ratio: number; start: number } {
  const maskPosition = Math.max(
    0,
    ((position + 0.5) * scale) / MASK_SCALE - 0.5,
  );
  const start = Math.min(MASK_SIZE - 1, Math.floor(maskPosition));

  return {
    end: Math.min(MASK_SIZE - 1, start + 1),
    ratio: maskPosition - start,
    start,
  };
}

function mix(from: number, to: number, ratio: number): number {
  return from + (to - from) * ratio;
}
