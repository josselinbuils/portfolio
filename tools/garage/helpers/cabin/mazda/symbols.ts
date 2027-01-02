import { createWriter } from '@/apps/Garage/components/Race/helpers/createWriter';

type Context = CanvasRenderingContext2D;

export const write = createWriter("'PT Sans', 'Avenir Next', sans-serif");

/** The small holes of a loudspeaker. */
export function drawDots(
  context: Context,
  radius: number,
  pitch: number,
  color: string,
): void {
  const rows = Math.ceil(radius / (0.87 * pitch));
  context.fillStyle = color;

  for (let row = -rows; row <= rows; row++) {
    for (let column = -rows; column <= rows; column++) {
      const x = pitch * (column + (row % 2 ? 0.5 : 0));
      const y = 0.87 * pitch * row;

      if (Math.hypot(x, y) < radius) {
        context.beginPath();
        context.arc(x, y, 0.33 * pitch, 0, 2 * Math.PI);
        context.fill();
      }
    }
  }
}

/** A path, drawn in a square of 24. */
export function drawSymbol(
  context: Context,
  path: string,
  x: number,
  y: number,
  size: number,
  { color = '#e4e4e2', isFull = false, line = 1.8 } = {},
): void {
  context.save();
  context.translate(x - size / 2, y - size / 2);
  context.scale(size / 24, size / 24);
  context.fillStyle = color;
  context.strokeStyle = color;
  context.lineWidth = line;

  if (isFull) {
    context.fill(new Path2D(path));
  } else {
    context.stroke(new Path2D(path));
  }
  context.restore();
}

/** Each in a square of 24. */
export const SYMBOLS = {
  arrowLeft: 'M11 5L4 12L11 19V15H20V9H11Z',
  arrowRight: 'M13 5L20 12L13 19V15H4V9H13Z',
  back: 'M8 4L3 9L8 14M3 9H15A5 5 0 0 1 15 19H9',
  beam: 'M12 5A8 7 0 0 0 12 19ZM15 6H22M15 10H22M15 14H22M15 18H22',
  car: 'M2 16V12L5 11L8 7H15L18 11L22 12V16H19A2 2 0 0 1 15 16H9A2 2 0 0 1 5 16Z',
  cruise: 'M4 17A9 9 0 1 1 20 17M12 13L17 8',
  defrost:
    'M3 8C8 5 16 5 21 8L19 18H5ZM8 21C6 18 10 16 8 12M12 21C10 18 14 16 12 12M16 21C14 18 18 16 16 12',
  defrostRear:
    'M4 6H20V17H4ZM8 21C6 17 10 14 8 10M12 21C10 17 14 14 12 10M16 21C14 17 18 14 16 10',
  face: 'M8 4A2 2 0 1 0 12 4A2 2 0 1 0 8 4M9 8V15H16V21M22 10H15M17 8L15 10L17 12',
  faceFeet:
    'M8 4A2 2 0 1 0 12 4A2 2 0 1 0 8 4M9 8V15H15V19M22 9H15M17 7L15 9L17 11M20 15V22M18 20L20 22L22 20',
  fan: 'M12 12C8 9 8 3 12 3S14 8 12 12C15 8 21 8 21 12S16 14 12 12C16 15 16 21 12 21S10 16 12 12C9 16 3 16 3 12S8 10 12 12',
  feet: 'M8 4A2 2 0 1 0 12 4A2 2 0 1 0 8 4M9 8V15H15V20M20 12V21M18 19L20 21L22 19',
  feetGlass:
    'M3 4C5 2 8 2 10 4L9 9H4ZM12 9A2 2 0 1 0 16 9A2 2 0 1 0 12 9M13 13V18H19V22',
  hazard: 'M12 4L21.5 20H2.5ZM12 10L16 17H8Z',
  home: 'M3 12L12 4L21 12H18V20H14V14H10V20H6V12Z',
  horn: 'M4 10V14H8L14 18V6L8 10ZM17 9V15',
  lane: 'M4 21L7 3M20 21L17 3M8 17V13L9.5 10H14.5L16 13V17Z',
  lock: 'M6 11H18V20H6ZM8 11V8A4 4 0 0 1 16 8V11',
  louder: 'M3 9V15H7L12 19V5L7 9ZM15 12H22M18.5 8.5V15.5',
  mute: 'M3 9V15H7L12 19V5L7 9ZM15 9L21 15M21 9L15 15',
  next: 'M4 5L11 12L4 19ZM12 5L19 12L12 19ZM20 5V19',
  note: 'M9 18A3 2.4 0 1 1 9 17.9V5L18 4V16A3 2.4 0 1 1 18 15.9',
  phone: 'M4 9C8 4 16 4 20 9V12H15V9H9V12H4ZM7 20H17V15L14 12H10L7 15Z',
  phoneDown: 'M3 15C8 9 16 9 21 15V17H16V14H8V17H3Z',
  previous: 'M20 5L13 12L20 19ZM12 5L5 12L12 19ZM4 5V19',
  quieter: 'M3 9V15H7L12 19V5L7 9ZM15 12H22',
  roof: 'M2 17V14L6 13L9 8L16 8M18 13H22V17H19A2 2 0 0 1 15 17H9A2 2 0 0 1 5 17Z',
  seat: 'M8 3L10 13H17L19 17H8L5 4ZM11 21H17',
  skid: 'M6 9L8 5H16L18 9V13H6ZM7 15C9 18 5 19 7 22M15 15C17 18 13 19 15 22',
  star: 'M12 3L14.7 9.2L21 9.8L16.2 14.2L17.7 21L12 17.4L6.3 21L7.8 14.2L3 9.8L9.3 9.2Z',
  sun: 'M8 12A4 4 0 1 0 16 12A4 4 0 1 0 8 12M12 2V5M12 19V22M2 12H5M19 12H22M5 5L7 7M17 17L19 19M19 5L17 7M7 17L5 19',
  talk: 'M4 21V16C2 14 2 11 2.5 9C4 3 12 3 13 8L15 12H13V15A2 2 0 0 1 11 17H10V21M17 9C18.5 11 18.5 14 17 16M20 6C23 10 23 15 20 19',
  usb: 'M4 8H20V16H4ZM7 12H17',
  window: 'M5 20V9C9 5 15 4 20 4V20ZM5 13H20M12 7V11',
  wiper: 'M2 9C8 4 16 4 22 9L19 16H5ZM12 15L7 8M8 20V22M12 20V22M16 20V22',
};
