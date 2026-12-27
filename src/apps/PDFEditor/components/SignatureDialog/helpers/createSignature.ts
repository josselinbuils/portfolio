import { type Point } from '../../../types/Geometry';

/** Sharp enough once it is printed. */
const PICTURE_SCALE = 4;
const TEXT_SIZE = 64;

export const SIGNATURE_FONT =
  '"Snell Roundhand", "Segoe Script", "Brush Script MT", cursive';
const STROKE_WIDTH = 2.5;

/** Only the ink, without the empty space around it. */
export async function createDrawnSignature(
  strokes: Point[][],
  color: string,
): Promise<Blob> {
  const xs = strokes.flat().map(({ x }) => x);
  const ys = strokes.flat().map(({ y }) => y);
  const left = Math.min(...xs) - STROKE_WIDTH;
  const top = Math.min(...ys) - STROKE_WIDTH;

  return createPicture(
    Math.max(...xs) + STROKE_WIDTH - left,
    Math.max(...ys) + STROKE_WIDTH - top,
    (context) => {
      context.translate(-left, -top);
      drawStrokes(context, strokes, color);
    },
  );
}

export async function createTypedSignature(
  text: string,
  color: string,
): Promise<Blob> {
  const font = `${TEXT_SIZE}px ${SIGNATURE_FONT}`;
  const context = new OffscreenCanvas(1, 1).getContext('2d');

  if (!context) {
    throw new Error('The signature cannot be drawn.');
  }
  context.font = font;
  const {
    actualBoundingBoxAscent: ascent,
    actualBoundingBoxDescent: descent,
    actualBoundingBoxLeft: left,
    actualBoundingBoxRight: right,
  } = context.measureText(text);

  return createPicture(left + right + 2, ascent + descent + 2, (target) => {
    target.font = font;
    target.fillStyle = color;
    target.fillText(text, left + 1, ascent + 1);
  });
}

/** Follows the points with a smooth line. */
export function drawStrokes(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  strokes: Point[][],
  color: string,
): void {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = STROKE_WIDTH;
  context.strokeStyle = color;

  for (const [first, ...points] of strokes) {
    let previous = first;

    context.beginPath();
    context.moveTo(first.x, first.y);

    for (const point of points) {
      context.quadraticCurveTo(
        previous.x,
        previous.y,
        (previous.x + point.x) / 2,
        (previous.y + point.y) / 2,
      );
      previous = point;
    }
    context.lineTo(previous.x, previous.y);
    context.stroke();
  }
}

async function createPicture(
  width: number,
  height: number,
  draw: (context: OffscreenCanvasRenderingContext2D) => void,
): Promise<Blob> {
  const canvas = new OffscreenCanvas(
    Math.ceil(width * PICTURE_SCALE),
    Math.ceil(height * PICTURE_SCALE),
  );
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('The signature cannot be drawn.');
  }
  context.scale(PICTURE_SCALE, PICTURE_SCALE);
  draw(context);
  return canvas.convertToBlob({ type: 'image/png' });
}
