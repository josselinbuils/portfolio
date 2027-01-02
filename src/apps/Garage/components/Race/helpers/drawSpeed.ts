import { createWriter } from './createWriter';

/** What the driver of the Honda e sees behind the steering wheel. */
export const SPEED_SCREEN = { height: 384, width: 1024 };

const BLUE = '#4a4dff';
const DIM = '#8d96a3';
const GREEN = '#17c964';
/** Of all the screens of the car. */
export const GROUND = '#050506';
/** In millimetres. */
const HEIGHT = 78.75;
const WHITE = '#f2f5fa';
const WIDTH = 210;

const write = createWriter(
  "'Helvetica Neue', 'Segoe UI', Roboto, Arial, sans-serif",
  { color: WHITE },
);

export type Drive = {
  /** Of the motor: from -1 when it brakes, to 1 at full power. */
  power: number;
  /** In km/h. */
  speed: number;
};

/** The car is parked unless it is driven. */
export function drawSpeed(canvas: HTMLCanvasElement, drive?: Drive): void {
  const context = canvas.getContext('2d')!;

  context.save();
  context.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.textBaseline = 'middle';
  context.fillStyle = GROUND;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  if (drive) {
    drawRoad(context, drive);
  } else {
    drawParked(context);
  }
  context.restore();
}

function drawBattery(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  context.fillStyle = WHITE;
  context.strokeStyle = WHITE;
  context.lineWidth = 0.5;
  context.strokeRect(x, y - 2.4, 11, 4.8);
  context.fillRect(x + 11.4, y - 1.1, 0.9, 2.2);
  context.fillRect(x + 0.9, y - 1.5, 7.3, 3);
}

/** From the front, in a ring that shows the charge. */
function drawCar(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  const fill = (color: string, draw: () => void) => {
    context.fillStyle = color;
    context.beginPath();
    draw();
    context.fill();
  };

  context.save();
  context.translate(x, y);
  fill('#e9edf2', () => {
    context.moveTo(-7.6, -6.4);
    context.quadraticCurveTo(0, -8.2, 7.6, -6.4);
    context.lineTo(10, 0);
    context.quadraticCurveTo(12, 1, 12, 4);
    context.lineTo(11.6, 9.4);
    context.lineTo(-11.6, 9.4);
    context.lineTo(-12, 4);
    context.quadraticCurveTo(-12, 1, -10, 0);
  });
  fill('#171b26', () => {
    context.moveTo(-6.6, -5.6);
    context.quadraticCurveTo(0, -7, 6.6, -5.6);
    context.lineTo(8.6, -0.4);
    context.lineTo(-8.6, -0.4);
  });
  fill('#10131b', () => context.roundRect(-9.8, 2.6, 19.6, 4, 2));
  fill('#eef3ff', () => {
    context.arc(-7.6, 4.6, 1.3, 0, 7);
    context.arc(7.6, 4.6, 1.3, 0, 7);
  });
  context.restore();
}

function drawClock(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
): void {
  context.strokeStyle = DIM;
  context.lineWidth = 0.5;
  context.beginPath();
  context.arc(x, y, 2.5, 0, 7);
  context.moveTo(x, y - 1.5);
  context.lineTo(x, y);
  context.lineTo(x + 1.1, y);
  context.stroke();
}

function drawParked(context: CanvasRenderingContext2D): void {
  const middle = WIDTH / 2;
  const center = 33;

  context.strokeStyle = WHITE;
  context.lineWidth = 1.1;
  context.beginPath();
  context.arc(middle, center, 21, -Math.PI / 2, 1.58 * Math.PI - 0.63);
  context.stroke();
  context.strokeStyle = '#3a4254';
  context.beginPath();
  context.arc(middle, center, 21, 1.58 * Math.PI - 0.55, 1.5 * Math.PI - 0.08);
  context.stroke();
  drawCar(context, middle, center + 6);
  write(context, '79', middle - 1.6, center - 11, 9);
  write(context, '%', middle + 6.6, center - 9.8, 4);

  write(context, 'CLIMATE', middle - 52, center - 5, 4.6, { weight: 500 });
  drawPump(context, middle + 52, center - 5, 1.3);

  for (const side of [-1, 1]) {
    drawClock(context, middle + 52 * side - 6.5, center + 6);
    write(context, 'OFF', middle + 52 * side + 4, center + 6, 4.6, {
      weight: 500,
    });
  }
  drawPump(context, middle - 14, 66, 0.9);
  write(context, '147', middle + 3, 66, 5, { weight: 500 });
  write(context, 'km', middle + 11.5, 66.4, 3.2);
}

/** An arc that goes up when the motor pushes, and down when it charges the battery. */
function drawPower(context: CanvasRenderingContext2D, power: number): void {
  const level = 54;
  const draw = (from: number, to: number, color: string, width: number) => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(getX(from), from);
    context.quadraticCurveTo(
      getX((from + to) / 2),
      (from + to) / 2,
      getX(to),
      to,
    );
    context.stroke();
  };
  const getX = (y: number) => 192 + 4.5 * Math.cos((y - level) / 26);

  write(context, 'POWER', 176, level - 3.2, 3.4);
  write(context, 'CHARGE', 176, level + 3.2, 3.4);
  context.fillStyle = WHITE;
  context.fillRect(163, level - 0.25, 33, 0.5);
  draw(level - 1, level - 33, '#23283a', 0.6);
  draw(level + 1, level + 13, '#1c3027', 0.6);

  if (Math.abs(power) > 0.02) {
    draw(
      level - Math.sign(power),
      level - (power > 0 ? 33 : 13) * Math.max(Math.min(power, 1), -1),
      power > 0 ? BLUE : GREEN,
      2,
    );
  }
}

/** A charging station. */
function drawPump(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  context.save();
  context.translate(x, y);
  context.scale(size, size);
  context.fillStyle = WHITE;
  context.fillRect(-2.8, -2.8, 3.6, 5.4);
  context.fillRect(-3.3, 2.4, 4.6, 0.7);
  context.fillStyle = GROUND;
  context.fillRect(-2.2, -2.2, 2.4, 1.6);
  context.strokeStyle = WHITE;
  context.lineWidth = 0.5;
  context.beginPath();
  context.moveTo(0.8, 0);
  context.quadraticCurveTo(2, 0, 2, 1.2);
  context.quadraticCurveTo(2.4, 2.6, 3, 1.2);
  context.lineTo(3, -1.4);
  context.stroke();
  context.restore();
}

function drawRoad(
  context: CanvasRenderingContext2D,
  { power, speed }: Drive,
): void {
  write(context, 'NORMAL', 40, 7.4, 3.5);
  write(context, 'D', 40, 16.6, 8.5);
  write(context, 'READY', 27.5, 16.8, 3, { color: GREEN, weight: 600 });
  context.strokeStyle = DIM;
  context.lineWidth = 0.7;
  context.beginPath();
  context.arc(67, 9.6, 4.6, 0, 7);
  context.moveTo(64.6, 9.6);
  context.lineTo(69.4, 9.6);
  context.stroke();

  write(context, speed.toFixed(), 113, 26, 30, { weight: 300 });
  write(context, 'km/h', speed < 99.5 ? 135 : 144, 35, 4.2);

  write(context, 'AVG', 16, 34, 3, { align: 'left', color: DIM });
  write(context, '18.0 kWh/100 km', 68, 34, 3.2, { align: 'right' });
  context.fillStyle = '#2b3242';
  context.fillRect(16, 38.4, 52, 2);
  context.fillStyle = '#5b8cff';
  context.fillRect(16, 38.4, 29, 2);
  write(context, 'Trip A', 16, 46.6, 3.2, { align: 'left', color: DIM });
  write(context, '24.6 km', 68, 46.6, 3.4, { align: 'right' });
  write(context, 'Trip B', 16, 53.6, 3.2, { align: 'left', color: DIM });
  write(context, '318.2 km', 68, 53.6, 3.4, { align: 'right' });

  // The lane, with a car ahead
  context.lineWidth = 0.9;
  context.strokeStyle = '#7f8896';
  context.beginPath();
  context.moveTo(99, 69);
  context.lineTo(108, 49);
  context.moveTo(131, 69);
  context.lineTo(122, 49);
  context.stroke();
  context.save();
  context.translate(115, 58.5);
  context.scale(0.46, 0.46);
  drawCar(context, 0, 0);
  context.restore();

  drawPower(context, power);
  write(context, '18', 15, 74.4, 4.4, { align: 'right' });
  write(context, '°C', 16, 74.2, 3, { align: 'left' });
  write(context, '012486', 27, 74.4, 4.4, { align: 'left' });
  write(context, 'km', 43.6, 74.6, 3, { align: 'left' });
  drawPump(context, 168, 74, 0.9);
  drawBattery(context, 174, 74);
  write(context, '79 %', 203, 74.4, 4.6, { align: 'right' });
}
