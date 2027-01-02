import { type Draw } from '../pictures';
import { write } from './symbols';

const BACK = '#131313';
const RED = '#d8232a';
const WHITE = '#f0efec';

/** In radians, clockwise from the bottom. */
const ENGINE_TURN = (32.6 * Math.PI) / 180;
const SPEED_TURN = (1.125 * Math.PI) / 180;

/** In thousands of turns per minute. */
export const drawEngineDial: Draw = (context) => {
  fillDisc(context, 54, '#1c1b1b');
  fillDisc(context, 42.5, BACK);
  context.strokeStyle = '#2f2e2d';
  context.lineWidth = 0.35;
  strokeArc(context, 42.5, 0, 2 * Math.PI);
  fillDisc(context, 27.7, '#0c0c0c');
  context.strokeStyle = '#3a3938';
  strokeArc(context, 27.7, 0, 2 * Math.PI);

  context.lineCap = 'butt';
  context.strokeStyle = WHITE;
  context.lineWidth = 0.95;

  for (let thousand = 0; thousand < 8; thousand++) {
    strokeArc(
      context,
      47,
      thousand * ENGINE_TURN + 0.024,
      (thousand + 1) * ENGINE_TURN - 0.024,
    );
    for (const part of [0.25, 0.5, 0.75]) {
      drawMark(context, (thousand + part) * ENGINE_TURN, 43.4, 46, 0.7);
    }
  }
  context.strokeStyle = RED;
  context.lineWidth = 2.6;
  strokeArc(context, 44.4, 7.5 * ENGINE_TURN, 7.97 * ENGINE_TURN);

  for (const thousand of [7.2, 7.29, 7.38]) {
    strokeArc(
      context,
      44.4,
      thousand * ENGINE_TURN,
      (thousand + 0.045) * ENGINE_TURN,
    );
  }
  context.strokeStyle = WHITE;
  context.fillStyle = WHITE;

  for (let thousand = 0; thousand <= 8; thousand++) {
    const angle = thousand * ENGINE_TURN;
    drawMark(context, angle, 42.6, 48.2, 1.4);
    write(context, String(thousand), ...getPlace(angle, 35.4), 9.2);
  }
  write(context, '×1000', 34.5, 10.2, 3.6);
  write(context, 'r/min', 34.5, 13.8, 3.6);

  // Where the gear is
  context.fillStyle = '#050505';
  context.strokeStyle = '#55524f';
  context.lineWidth = 0.4;
  context.beginPath();
  context.moveTo(13.5, 12.5);
  context.lineTo(39.5, 15.5);
  context.arc(0, 0, 42.4, 0.38, 1.25);
  context.closePath();
  context.fill();
  context.stroke();
};

/** In kilometres per hour. */
export const drawSpeedDial: Draw = (context) => {
  fillDisc(context, 48, BACK);
  context.strokeStyle = '#2b2a29';
  context.lineWidth = 0.35;
  strokeArc(context, 41.5, 0, 2 * Math.PI);
  fillDisc(context, 20, '#0c0c0c');
  context.lineCap = 'butt';
  context.strokeStyle = WHITE;
  context.fillStyle = WHITE;

  for (let speed = 0; speed <= 240; speed += 10) {
    const angle = speed * SPEED_TURN;

    if (speed % 20 === 0) {
      drawMark(context, angle, 35.2, 39.8, 1.05);
      // The ones at the sides are wide
      const radius = 31.6 - 2.6 * Math.abs(Math.sin(angle));
      write(context, String(speed), ...getPlace(angle, radius), 6.2);
    } else {
      drawMark(context, angle, 37, 39.8, 0.6);
    }
  }
  write(context, 'km/h', 29.5, 6.2, 3.4);
};

/** What the car says at the left: the engine, the trip and the fuel. */
export const drawTripDial: Draw = (context) => {
  fillDisc(context, 48, '#030304');
  context.lineCap = 'butt';

  for (const [isFuel, from] of [
    [false, Math.PI - 0.87],
    [true, -0.87],
  ] as const) {
    context.strokeStyle = WHITE;
    context.lineWidth = 0.7;
    strokeArc(context, 38, from, from + 1.74);

    for (let index = 0; index <= 8; index++) {
      const angle = from + (index / 8) * 1.74;
      drawMark(context, angle, index % 4 === 0 ? 33.8 : 35.8, 38, 0.6);
    }
    context.lineWidth = 1.9;
    context.strokeStyle = isFuel ? WHITE : '#3f7fe0';
    strokeArc(context, 36.4, from, from + (isFuel ? 0.02 : 0.3));

    if (!isFuel) {
      context.strokeStyle = RED;
      strokeArc(context, 36.4, from + 1.5, from + 1.74);
    }
    // Its needle
    const [right, down] = getPlace(from + (isFuel ? 0.44 : 0.87), 33);
    const [farRight, farDown] = getPlace(from + (isFuel ? 0.44 : 0.87), 38.6);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(right, down);
    context.lineTo(farRight, farDown);
    context.stroke();
  }
  context.fillStyle = WHITE;
  write(context, '50', -27.5, -22.5, 3.2);
  write(context, '130', 27, -22.5, 3.2);
  write(context, '0', 30.5, 25, 3.4);
  write(context, '1', -30.5, 25, 3.4);
  drawThermometer(context);
  drawPump(context, 0, 27.5);

  write(context, 'TRIP A', -19, -14, 4);
  write(context, '128.6', 18, -14.5, 7.4, { align: 'right' });
  write(context, 'km', 24, -13.6, 3.6);
  write(context, 'Ø', -22, -4, 5);
  write(context, '6.4', 15, -4.5, 7.4, { align: 'right' });
  write(context, 'l/100km', 23.5, -3.6, 3.4);
  context.fillStyle = '#2a2c30';
  context.fillRect(-24, 2.6, 48, 3);
  context.fillStyle = '#4f8fe8';
  context.fillRect(-24, 2.6, 29, 3);
  context.fillStyle = WHITE;
  context.fillRect(-25, 9.4, 50, 0.35);
  write(context, '21 °C', -15, 15, 5.4);
  write(context, '8 430 km', 12.5, 15, 5.4);
};

function drawMark(
  context: CanvasRenderingContext2D,
  angle: number,
  inner: number,
  outer: number,
  width: number,
): void {
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(...getPlace(angle, inner));
  context.lineTo(...getPlace(angle, outer));
  context.stroke();
}

function drawPump(
  context: CanvasRenderingContext2D,
  right: number,
  down: number,
): void {
  context.fillRect(right - 2, down - 2.4, 3, 4.8);
  context.lineWidth = 0.5;
  context.strokeStyle = WHITE;
  context.beginPath();
  context.moveTo(right + 1, down);
  context.lineTo(right + 2, down);
  context.lineTo(right + 2, down + 1.8);
  context.lineTo(right + 2.8, down + 1.8);
  context.lineTo(right + 2.8, down - 1.2);
  context.lineTo(right + 1.8, down - 2.2);
  context.stroke();
  context.fillStyle = '#030304';
  context.fillRect(right - 1.5, down - 1.8, 2, 1.4);
  context.fillStyle = WHITE;
}

function drawThermometer(context: CanvasRenderingContext2D): void {
  context.fillRect(-0.5, -30, 1, 4.6);
  context.beginPath();
  context.arc(0, -25, 1.1, 0, 2 * Math.PI);
  context.fill();
  context.fillRect(0.5, -29.4, 1.4, 0.5);
  context.fillRect(0.5, -27.8, 1.4, 0.5);
  context.fillRect(-3.6, -23.6, 2.2, 0.5);
  context.fillRect(1.4, -23.6, 2.2, 0.5);
}

function fillDisc(
  context: CanvasRenderingContext2D,
  radius: number,
  color: string,
): void {
  context.fillStyle = color;
  context.beginPath();
  context.arc(0, 0, radius, 0, 2 * Math.PI);
  context.fill();
}

function getPlace(
  angle: number,
  radius: number,
): [right: number, down: number] {
  return [-radius * Math.sin(angle), radius * Math.cos(angle)];
}

function strokeArc(
  context: CanvasRenderingContext2D,
  radius: number,
  start: number,
  end: number,
): void {
  context.beginPath();
  context.arc(0, 0, radius, start + Math.PI / 2, end + Math.PI / 2);
  context.stroke();
}
