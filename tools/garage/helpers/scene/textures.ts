import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

import { createRandom } from '@/apps/shared/utils/createRandom';

const { PI } = Math;
const CREAM = '#f4efe0';
const INK = '#1b1c1f';
const RED = '#a3161c';
/** The bricks and the planks are then the same each time. */
const random = createRandom(7);

/** As wide as 22 dm of wall, and half as high. */
export const BRICKS = draw(1024, 1024, (context) => {
  const columns = 8;
  const height = 64;
  const width = 128;

  context.fillStyle = '#8f8a83';
  context.fillRect(0, 0, 1024, 1024);

  for (let row = 0; row < 16; row++) {
    for (let column = -1; column < columns; column++) {
      context.fillStyle = `hsl(${10 + random() * 9} ${34 + random() * 14}% ${30 + random() * 13}%)`;
      context.fillRect(
        (column + (row % 2) / 2) * width + 3,
        row * height + 3,
        width - 6,
        height - 6,
      );
    }
  }
  for (let grain = 0; grain < 26_000; grain++) {
    const color = random() > 0.5 ? '255 240 220' : '20 10 8';
    context.fillStyle = `rgb(${color} / ${random() * 0.1})`;
    context.fillRect(random() * 1024, random() * 1024, 3, 3);
  }
});

export const CLOCK = draw(1024, 1024, (context) => {
  const drawHand = (
    angle: number,
    length: number,
    width: number,
    color: string,
  ) => {
    context.save();
    context.rotate(angle);
    context.lineWidth = width;
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(0, 60);
    context.lineTo(0, -length);
    context.stroke();
    context.restore();
  };

  context.fillStyle = CREAM;
  context.fillRect(0, 0, 1024, 1024);
  context.translate(512, 512);
  context.fillStyle = INK;

  for (let minute = 0; minute < 60; minute++) {
    const [width, height] = minute % 5 ? [4, 20] : [12, 46];
    context.fillRect(-width / 2, -460, width, height);
    context.rotate(PI / 30);
  }
  context.lineCap = 'round';
  drawHand(5.27, 246, 20, INK);
  drawHand(0.84, 369, 13, INK);
  drawHand(3.4, 389, 5, RED);
  context.beginPath();
  context.arc(0, 0, 18, 0, 2 * PI);
  context.fill();
});

export const LETTERING = draw(2048, 400, (context) => {
  context.fillStyle = '#e6dcc6';
  write(context, 'GARAGE', 1024, 220, 344, 'italic');
});

/** For a pegboard of 46 holes by 14. */
export const PEGS = draw(2048, 660, (context) => {
  context.fillStyle = '#47565c';
  context.fillRect(0, 0, 2048, 660);
  context.fillStyle = '#1e272b';

  for (let column = 0; column < 46; column++) {
    for (let row = 0; row < 14; row++) {
      context.beginPath();
      context.arc(
        ((column + 0.5) * 2048) / 46,
        ((row + 0.5) * 660) / 14,
        6.4,
        0,
        2 * PI,
      );
      context.fill();
    }
  }
});

export const PLANKS = draw(1024, 1024, (context) => {
  for (let left = 0; left < 1024; left += 128) {
    context.fillStyle = `hsl(28 ${30 + random() * 10}% ${27 + random() * 9}%)`;
    context.fillRect(left, 0, 125, 1024);

    for (let fibre = 0; fibre < 26; fibre++) {
      context.fillStyle = `rgb(20 10 4 / ${0.05 + random() * 0.1})`;
      context.fillRect(left + random() * 128, 0, 1 + random() * 2, 1024);
    }
  }
});

export const SIGN = draw(1024, 1024, (context) => {
  context.fillStyle = RED;
  context.fillRect(0, 0, 1024, 1024);
  context.fillStyle = CREAM;
  context.lineWidth = 26;
  context.strokeStyle = CREAM;
  context.beginPath();
  context.arc(512, 512, 450, 0, 2 * PI);
  context.stroke();
  context.fillRect(51, 399, 922, 226);
  write(context, 'OIL', 512, 276, 154);
  write(context, 'TYRES', 512, 748, 154);
  context.fillStyle = RED;
  write(context, 'SERVICE', 512, 517, 195);
});

/** Goes around a can. */
export function createLabel(color: string, text: string): CanvasTexture {
  return draw(1024, 256, (context) => {
    context.fillStyle = color;
    context.fillRect(0, 0, 1024, 256);
    context.fillStyle = CREAM;
    context.fillRect(0, 77, 1024, 108);
    context.fillStyle = color;
    [128, 384, 640, 896].forEach((x) => write(context, text, x, 133, 67));
  });
}

export function draw(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = height;
  canvas.width = width;
  paint(canvas.getContext('2d')!);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;

  return texture;
}

function write(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  style = '',
): void {
  context.font = `${style} 900 ${size}px "Arial Narrow", Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, x, y);
}
