import { type ConditionalLook } from '../../../store/conditionalLooks';

type Icon = {
  color: string;
  /** Of an arrow, in quarters of a half turn from the top. */
  direction?: number;
  /** How many parts are filled. */
  level?: number;
  shape:
    | 'arrow'
    | 'bars'
    | 'check'
    | 'circle'
    | 'cross'
    | 'diamond'
    | 'flag'
    | 'mark'
    | 'pie'
    | 'triangle';
  /** Around the shape. */
  surround?: 'black' | 'circle';
};

const BLACK = '#3c4043';
const BLUE = '#3f7cc4';
const GRAY = '#7f868d';
const GREEN = '#4aa564';
const PALE = '#d3d7db';
const RED = '#d9534f';
const YELLOW = '#f0b429';

const BAR_COUNT = 4;
/** Side of the square where the shapes are described. */
const SIZE = 16;

const FILLS = {
  arrow: 'M8 1 14 8H10.5V15H5.5V8H2Z',
  circle: 'M1 8a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z',
  diamond: 'M8 .5 15.5 8 8 15.5 .5 8Z',
  flag: 'M2.5 1H4V15H2.5ZM5 1.5 14 5.5 5 9.5Z',
  triangle: 'M8 1 15.5 14.5H.5Z',
};
const STROKES = {
  check: 'M4 8.5 7 11.5 12 5',
  cross: 'M5 5 11 11M11 5 5 11',
  mark: 'M8 4V8.7M8 11.4V11.6',
};

const TRAFFIC_LIGHTS = createIcons('circle', [RED, YELLOW, GREEN]);

/** From the lowest values, by the names that the files use. */
const SETS: Record<string, Icon[] | undefined> = {
  '3Arrows': createArrows([4, 2, 0], [RED, YELLOW, GREEN]),
  '3ArrowsGray': createArrows([4, 2, 0]),
  '3Flags': createIcons('flag', [RED, YELLOW, GREEN]),
  '3Signs': [
    { color: RED, shape: 'diamond' },
    { color: YELLOW, shape: 'triangle' },
    { color: GREEN, shape: 'circle' },
  ],
  '3Symbols': createSymbols('circle'),
  '3Symbols2': createSymbols(),
  '3TrafficLights1': TRAFFIC_LIGHTS,
  '3TrafficLights2': TRAFFIC_LIGHTS.map((icon) => ({
    ...icon,
    surround: 'black',
  })),
  '4Arrows': createArrows([4, 3, 1, 0], [RED, YELLOW, YELLOW, GREEN]),
  '4ArrowsGray': createArrows([4, 3, 1, 0]),
  '4Rating': createLevels('bars', [1, 2, 3, 4]),
  '4RedToBlack': createIcons('circle', [BLACK, GRAY, '#e8a09c', RED]),
  '4TrafficLights': createIcons('circle', [BLACK, RED, YELLOW, GREEN]),
  '5Arrows': createArrows(
    [4, 3, 2, 1, 0],
    [RED, YELLOW, YELLOW, YELLOW, GREEN],
  ),
  '5ArrowsGray': createArrows([4, 3, 2, 1, 0]),
  '5Quarters': createLevels('pie', [0, 1, 2, 3, 4]),
  '5Rating': createLevels('bars', [0, 1, 2, 3, 4]),
};

export function drawIcon(
  context: CanvasRenderingContext2D,
  { index, name }: NonNullable<ConditionalLook['icon']>,
  x: number,
  y: number,
  size: number,
): void {
  const icon = SETS[name]?.at(index);

  if (!icon) {
    return;
  }
  const { color, direction = 0, level = 0, shape, surround } = icon;

  context.save();
  context.translate(x, y);
  context.scale(size / SIZE, size / SIZE);
  context.fillStyle = color;

  switch (shape) {
    case 'bars':
      for (let bar = 0; bar < BAR_COUNT; bar++) {
        const height = 5 + bar * 3;

        context.fillStyle = bar < level ? color : PALE;
        context.fillRect(bar * 4 + 0.5, 15 - height, 3, height);
      }
      break;
    case 'check':
    case 'cross':
    case 'mark':
      if (surround) {
        context.fill(new Path2D(FILLS.circle));
      }
      context.strokeStyle = surround ? '#ffffff' : color;
      context.lineWidth = surround ? 2 : 2.8;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.stroke(new Path2D(STROKES[shape]));
      break;
    case 'pie':
      context.fillStyle = PALE;
      context.fill(new Path2D(FILLS.circle));
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(8, 8);
      context.arc(8, 8, 7, -Math.PI / 2, ((level - 1) * Math.PI) / 2);
      context.fill();
      break;
    default:
      if (surround) {
        context.fillStyle = BLACK;
        context.beginPath();
        context.roundRect(0, 0, SIZE, SIZE, 3);
        context.fill();
        context.fillStyle = color;
        context.translate(2, 2);
        context.scale(0.75, 0.75);
      }
      context.translate(SIZE / 2, SIZE / 2);
      context.rotate((direction * Math.PI) / 4);
      context.translate(-SIZE / 2, -SIZE / 2);
      context.fill(new Path2D(FILLS[shape]));
  }
  context.restore();
}

function createArrows(
  directions: readonly number[],
  colors?: readonly string[],
): Icon[] {
  return directions.map((direction, index) => ({
    color: colors?.[index] ?? GRAY,
    direction,
    shape: 'arrow',
  }));
}

function createIcons(shape: Icon['shape'], colors: readonly string[]): Icon[] {
  return colors.map((color) => ({ color, shape }));
}

function createLevels(
  shape: 'bars' | 'pie',
  levels: readonly number[],
): Icon[] {
  return levels.map((level) => ({
    color: shape === 'bars' ? BLUE : BLACK,
    level,
    shape,
  }));
}

function createSymbols(surround?: 'circle'): Icon[] {
  return [
    { color: RED, shape: 'cross', surround },
    { color: YELLOW, shape: 'mark', surround },
    { color: GREEN, shape: 'check', surround },
  ];
}
