import { CIRCUIT } from '../engine/circuit';
import { type Motion } from '../engine/drive';
import { createWriter } from './createWriter';
import { findTurns } from './findTurns';

type Place = Pick<Motion, 'heading' | 'x' | 'z'>;

/** What is seen of the track, from behind and above the car, in metres. */
const CAMERA = { behind: 62, focal: 430, height: 46, slope: 0.52 };
const FONT = "'Archivo Narrow', 'Arial Narrow', sans-serif";
/** Between the bars at the top and at the bottom. */
const MAP = { bottom: 392, top: 64 };
const NEAR = 8;
export const MAP_SCREEN = { height: 480, width: 800 };
const WHITE = '#f2f2f0';

const write = createWriter(FONT, { align: 'left', color: WHITE, weight: 500 });

const TURNS = findTurns(70).map(({ end, start }, index) => ({
  ...CIRCUIT.getPlace({ distance: (start + end) / 2, offset: 0 }),
  name: `Turn ${index + 1}`,
}));

type Projection = ReturnType<typeof createProjection>;

/** The screen of the Mazda: the track ahead of it, with the others as dots. */
export function drawMap(
  canvas: HTMLCanvasElement,
  car: Place,
  others: Pick<Place, 'x' | 'z'>[],
  time: string,
): void {
  const { height, width } = canvas;
  const context = canvas.getContext('2d')!;
  const project = createProjection(car);

  context.fillStyle = '#050506';
  context.fillRect(0, 0, width, height);
  context.textBaseline = 'middle';
  context.save();
  context.beginPath();
  context.rect(0, MAP.top, width, MAP.bottom - MAP.top);
  context.clip();
  drawFields(context, project);
  drawRoad(context, project, '#8d8d8d', 11);
  drawRoad(context, project, '#c9c9c6', 7);
  drawNames(context, project);

  for (const other of others) {
    const spot = project(other.x, other.z);

    if (spot) {
      context.fillStyle = '#f0a03c';
      context.strokeStyle = '#050506';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(
        spot.x,
        spot.y,
        Math.max(5, 5.5 * spot.scale),
        0,
        2 * Math.PI,
      );
      context.fill();
      context.stroke();
    }
  }
  drawCar(context, project(car.x, car.z)!);
  context.restore();
  drawTopBar(context, time);
  drawBottomBar(context);
}

/** @returns Where a point of the ground is, unless it is behind. */
function createProjection({ heading, x: carX, z: carZ }: Place) {
  const { behind, focal, height, slope } = CAMERA;
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const [down, along] = [Math.sin(slope), Math.cos(slope)];

  return (x: number, z: number) => {
    const ahead = (x - carX) * sin + (z - carZ) * cos + behind;
    const left = (x - carX) * cos - (z - carZ) * sin;
    const depth = ahead * along + height * down;
    const low = height * along - ahead * down;

    return depth < NEAR
      ? undefined
      : {
          scale: focal / depth / 5,
          x: MAP_SCREEN.width / 2 - (focal * left) / depth,
          y: 212 + (focal * low) / depth,
        };
  };
}

/** A thin line that is higher at both ends. */
function drawArch(context: CanvasRenderingContext2D, y: number): void {
  context.strokeStyle = '#d6d6d4';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, y - 4);
  context.quadraticCurveTo(
    MAP_SCREEN.width / 2,
    y + 4,
    MAP_SCREEN.width,
    y - 4,
  );
  context.stroke();
}

function drawBottomBar(context: CanvasRenderingContext2D): void {
  const top = MAP.bottom;
  const gradient = context.createLinearGradient(0, top, 0, MAP_SCREEN.height);
  gradient.addColorStop(0, '#7c1408');
  gradient.addColorStop(1, '#e0401c');

  context.fillStyle = '#08080a';
  context.fillRect(0, top, MAP_SCREEN.width, MAP_SCREEN.height - top);
  context.fillStyle = gradient;
  context.fillRect(100, top + 2, 100, MAP_SCREEN.height - top);
  drawArch(context, top);
  context.strokeStyle = '#4a4a4c';
  context.lineWidth = 1.5;
  context.beginPath();

  for (let cell = 1; cell < 8; cell++) {
    context.moveTo(100 * cell, top + 16);
    context.lineTo(100 * cell, MAP_SCREEN.height - 14);
  }
  context.stroke();

  const icons: [d: string, color?: string, isLine?: boolean][] = [
    ['M-15 0a15 15 0 1 0 30 0a15 15 0 1 0 -30 0M-7 -2L0 6L8 -3', WHITE, true],
    [
      'M-13 -16V16M-13 -14C-4 -19 2 -9 12 -14V2C2 7 -4 -3 -13 2M8 12H18M13 7V17',
    ],
    ['M0 -14V-10M-5 -3H1V12M-7 13H8'],
    ['M-13 -16V16M-13 -14C-4 -19 2 -9 12 -14V2C2 7 -4 -3 -13 2', '#3c3c3e'],
    [
      'M0 16C-4 8 -11 2 -11 -5A11 11 0 0 1 11 -5C11 2 4 8 0 16ZM-3 -5A3 3 0 0 0 3 -5A3 3 0 0 0 -3 -5',
    ],
    ['M-9 15C-12 4 10 4 7 -6C6 -11 2 -14 -3 -14', '#3c3c3e'],
    [''],
    [
      'M-7 0A7 7 0 1 0 7 0A7 7 0 1 0 -7 0M0 -15V-10M0 10V15M-15 0H-10M10 0H15M-10.6 -10.6L-7 -7M7 7L10.6 10.6M10.6 -10.6L7 -7M-7 7L-10.6 10.6',
    ],
  ];
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = 4;

  icons.forEach(([path, color = WHITE], index) => {
    context.save();
    context.translate(100 * index + 50, top + 45);
    context.strokeStyle = color;
    context.stroke(new Path2D(path));
    context.restore();
  });
  write(context, '2D', 650, top + 46, 32, { align: 'center' });
}

function drawCar(
  context: CanvasRenderingContext2D,
  { x, y }: { x: number; y: number },
): void {
  context.beginPath();
  context.moveTo(x, y - 19);
  context.lineTo(x + 26, y + 13);
  context.lineTo(x, y + 5);
  context.lineTo(x - 26, y + 13);
  context.closePath();
  context.fillStyle = '#3f6fe0';
  context.fill();
  context.lineJoin = 'round';
  context.lineWidth = 3.5;
  context.strokeStyle = '#ffffff';
  context.stroke();
}

/** Lines on the ground, for its slope to be seen. */
function drawFields(
  context: CanvasRenderingContext2D,
  project: Projection,
): void {
  context.strokeStyle = '#26282a';
  context.lineWidth = 1.5;
  context.beginPath();

  for (let line = -10; line <= 10; line++) {
    for (let step = -10; step < 10; step++) {
      for (const points of [
        [line, step, line, step + 1],
        [step, line, step + 1, line],
      ]) {
        const [x1, z1, x2, z2] = points.map((value) => 45 * value);
        const start = project(x1, z1 + 130);
        const end = project(x2, z2 + 130);

        if (start && end) {
          context.moveTo(start.x, start.y);
          context.lineTo(end.x, end.y);
        }
      }
    }
  }
  context.stroke();
}

function drawNames(
  context: CanvasRenderingContext2D,
  project: Projection,
): void {
  for (const { name, x, z } of TURNS) {
    const spot = project(x, z);

    if (!spot || spot.y < 110 || spot.y > 300 || spot.scale < 0.3) {
      continue;
    }
    context.font = `500 24px ${FONT}`;

    const width = context.measureText(name).width + 24;
    const [left, top] = [spot.x - 20, spot.y - 56];

    context.beginPath();
    context.roundRect(left, top, width, 36, 6);
    context.moveTo(left + 14, top + 36);
    context.lineTo(spot.x, spot.y - 6);
    context.lineTo(left + 28, top + 36);
    context.fillStyle = '#050506';
    context.fill();
    context.strokeStyle = WHITE;
    context.lineWidth = 2;
    context.stroke();
    write(context, name, left + 12, top + 19, 24);
  }
}

function drawRoad(
  context: CanvasRenderingContext2D,
  project: Projection,
  color: string,
  width: number,
): void {
  const { steps } = CIRCUIT;
  context.lineCap = 'round';
  context.strokeStyle = color;

  for (let index = 0; index < steps.length; index += 2) {
    const start = project(steps[index].x, steps[index].z);
    const next = steps[(index + 2) % steps.length];
    const end = project(next.x, next.z);

    if (start && end) {
      context.lineWidth = Math.max(1.5, width * start.scale);
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(end.x, end.y);
      context.stroke();
    }
  }
}

function drawTopBar(context: CanvasRenderingContext2D, time: string): void {
  context.fillStyle = '#08080a';
  context.fillRect(0, 0, MAP_SCREEN.width, MAP.top);
  drawArch(context, MAP.top);
  context.fillStyle = WHITE;
  context.fill(new Path2D('M12 32L30 16L48 32H43V47H34V37H26V47H17V32Z'));
  context.fillRect(61, 16, 1.5, 32);
  context.fill(
    new Path2D(
      'M76 24L86 20V44L76 48ZM89 20L97 24V48L89 44ZM100 24L108 20V44L100 48Z',
    ),
  );
  write(context, 'Navigation', 122, 33, 33);
  write(context, time, 784, 33, 33, { align: 'right' });
}
