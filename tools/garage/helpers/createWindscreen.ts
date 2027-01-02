import { Box3, BufferAttribute, Vector2, Vector3 } from 'three';

import { type Part } from './createParts';

const BLACK = '#050506';
/** In metres: what is printed all around, and the dots inside it. */
const BORDER = 0.022;
/** What the glass that looks clear lets through. */
export const CLEAR = '#fafcfb';
const DOT = 0.0032;
const PIXELS_PER_METRE = 1000;

/** Gives its glass a printed border. */
export function createWindscreen({ geometry, material }: Part): Part {
  const { position } = geometry.attributes;
  const box = new Box3().setFromBufferAttribute(position as BufferAttribute);
  const [width, height, depth] = box.getSize(new Vector3()).toArray();
  const length = Math.hypot(height, depth);
  const spots = Array.from(
    { length: position.count },
    (_, index) =>
      new Vector2(
        (position.getX(index) - box.min.x) / width,
        (position.getY(index) - box.min.y) / height,
      ),
  );
  const uvs = Float32Array.from(spots.flatMap((spot) => spot.toArray()));

  return {
    geometry: geometry.setAttribute('uv', new BufferAttribute(uvs, 2)),
    material,
    picture: drawGlass(
      spots,
      new Vector2(width, length).multiplyScalar(PIXELS_PER_METRE),
    ),
  };
}

/** It lets its color through. */
function drawGlass(spots: Vector2[], size: Vector2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const border = BORDER * PIXELS_PER_METRE;
  const dot = DOT * PIXELS_PER_METRE;
  const { height, width } = Object.assign(canvas, {
    height: size.y,
    width: size.x,
  });
  const context = canvas.getContext('2d')!;
  const outline = getOutline(spots);

  context.fillStyle = CLEAR;
  context.fillRect(0, 0, width, height);
  context.lineCap = 'round';
  context.strokeStyle = BLACK;

  const drawOutline = (inset: number, lineWidth: number) => {
    context.beginPath();
    for (const { x, y } of outline) {
      context.lineTo(
        width / 2 + (x - 0.5) * (width - 2 * inset),
        height / 2 - (y - 0.5) * (height - 2 * inset),
      );
    }
    context.closePath();
    context.lineWidth = lineWidth;
    context.stroke();
  };
  drawOutline(0, 2 * border);
  context.setLineDash([0, dot]);

  // Smaller and smaller dots towards the glass
  for (let row = 0; row < 4; row++) {
    drawOutline(border + row * dot, dot * (0.92 - 0.2 * row));
  }
  return canvas;
}

/** What goes the furthest in each direction. */
function getOutline(spots: Vector2[]): Vector2[] {
  const middle = new Vector2(0.5, 0.5);

  return Array.from({ length: 180 }, (_, index) => {
    const direction = new Vector2(1, 0).rotateAround(
      new Vector2(),
      (index * Math.PI) / 90,
    );
    const reaches = spots.map((spot) =>
      spot.clone().sub(middle).dot(direction),
    );
    return spots[reaches.indexOf(Math.max(...reaches))];
  });
}
