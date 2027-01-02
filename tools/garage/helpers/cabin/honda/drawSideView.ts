import { createRandom } from '@/apps/shared/utils/createRandom';

/** What the camera on the side of the car sees in the garage, mirrored. */
export function drawSideView(isLeft: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const [width, height] = [504, 336];
  canvas.height = height;
  canvas.width = width;

  const context = canvas.getContext('2d')!;
  const random = createRandom(isLeft ? 5 : 9);
  const shine = (
    from: [number, number],
    to: [number, number],
    colors: string[],
  ) => {
    const gradient = context.createLinearGradient(...from, ...to);
    colors.forEach((color, index) =>
      gradient.addColorStop(index / (colors.length - 1), color),
    );
    return gradient;
  };

  context.filter = 'blur(1.2px)';

  if (!isLeft) {
    context.translate(width, 0);
    context.scale(-1, 1);
  }
  // The wall, its bricks and its white bottom
  context.fillStyle = '#7d3f31';
  context.fillRect(0, 0, width, height);

  for (let row = 0; row < 15; row++) {
    for (let column = -1; column < 24; column++) {
      context.fillStyle = `hsl(${9 + random() * 8} ${34 + random() * 12}% ${27 + random() * 12}%)`;
      context.fillRect((column + (row % 2) / 2) * 23, row * 8, 21.6, 7);
    }
  }
  context.fillStyle = shine([0, 112], [0, 196], ['#d9d2c4', '#bcb4a5']);
  context.fillRect(0, 118, width, 84);
  // A window
  context.fillStyle = '#1e2326';
  context.fillRect(58, 0, 170, 96);
  context.fillStyle = shine([0, 0], [0, 90], ['#e9f2f8', '#dfe8dc', '#8fa277']);

  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 2; row++) {
      context.fillRect(63 + column * 55, row * 46, 51, 42);
    }
  }
  // The floor, with the light of the door
  context.fillStyle = shine(
    [0, 200],
    [0, height],
    ['#77746e', '#aaa69d', '#c6c2b9'],
  );
  context.fillRect(0, 200, width, height);
  context.fillStyle = 'rgb(240 236 226 / 0.35)';
  context.beginPath();
  context.moveTo(40, 226);
  context.lineTo(300, 214);
  context.lineTo(340, height);
  context.lineTo(0, height);
  context.fill();
  // The side of the car
  context.fillStyle = shine(
    [330, 0],
    [width, 0],
    ['#8f9396', '#dfe2e3', '#f2f4f4', '#c9cdcf'],
  );
  context.beginPath();
  context.moveTo(width, 52);
  context.bezierCurveTo(430, 66, 372, 120, 352, 168);
  context.bezierCurveTo(338, 214, 348, 262, 372, 284);
  context.bezierCurveTo(430, 312, 470, 322, width, 330);
  context.fill();
  context.fillStyle = '#14181b';
  context.beginPath();
  context.moveTo(width, 50);
  context.bezierCurveTo(450, 62, 410, 92, 392, 126);
  context.lineTo(width, 138);
  context.fill();
  context.strokeStyle = 'rgb(60 64 68 / 0.7)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(430, 134);
  context.bezierCurveTo(418, 190, 424, 250, 446, 300);
  context.stroke();
  // Its screen shines less than the day
  context.fillStyle = 'rgb(8 10 14 / 0.4)';
  context.fillRect(0, 0, width, height);

  return canvas;
}
