import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faBluetoothB } from '@fortawesome/free-brands-svg-icons/faBluetoothB';
import { faCircle } from '@fortawesome/free-regular-svg-icons/faCircle';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons/faArrowLeft';
import { faArrowTurnUp } from '@fortawesome/free-solid-svg-icons/faArrowTurnUp';
import { faCarOn } from '@fortawesome/free-solid-svg-icons/faCarOn';
import { faChargingStation } from '@fortawesome/free-solid-svg-icons/faChargingStation';
import { faCompass } from '@fortawesome/free-solid-svg-icons/faCompass';
import { faDiagramProject } from '@fortawesome/free-solid-svg-icons/faDiagramProject';
import { faDisplay } from '@fortawesome/free-solid-svg-icons/faDisplay';
import { faEnvelope } from '@fortawesome/free-solid-svg-icons/faEnvelope';
import { faFan } from '@fortawesome/free-solid-svg-icons/faFan';
import { faFish } from '@fortawesome/free-solid-svg-icons/faFish';
import { faGear } from '@fortawesome/free-solid-svg-icons/faGear';
import { faLocationArrow } from '@fortawesome/free-solid-svg-icons/faLocationArrow';
import { faPhone } from '@fortawesome/free-solid-svg-icons/faPhone';
import { faPlug } from '@fortawesome/free-solid-svg-icons/faPlug';
import { faRotate } from '@fortawesome/free-solid-svg-icons/faRotate';
import { faSignal } from '@fortawesome/free-solid-svg-icons/faSignal';
import { faTableCells } from '@fortawesome/free-solid-svg-icons/faTableCells';
import { faTowerBroadcast } from '@fortawesome/free-solid-svg-icons/faTowerBroadcast';
import { faTv } from '@fortawesome/free-solid-svg-icons/faTv';
import { faWifi } from '@fortawesome/free-solid-svg-icons/faWifi';

import { createWriter } from '@/apps/Garage/components/Race/helpers/createWriter';
import { GROUND } from '@/apps/Garage/components/Race/helpers/drawSpeed';
import { createRandom } from '@/apps/shared/utils/createRandom';

import { drawIcon } from '../drawIcon';
import { type Draw, drawPicture } from '../pictures';

type Tile = [color: string, icon: IconDefinition, label: string];
const AMBER = '#eca017';
const BLUE = '#3e7fff';
const WHITE = '#eef1f5';
/** In millimetres, of each of the two big screens. */
export const SCREEN = { height: 110, width: 292 };
const PICTURE_WIDTH = 1024;
const LEFT_MENU: Tile[] = [
  ['#dc0709', faCompass, 'Navigation'],
  [AMBER, faCircle, 'Assistant'],
  ['#11c935', faPhone, 'Phone'],
  [AMBER, faCarOn, 'EV menu'],
  [AMBER, faEnvelope, 'Message'],
  [AMBER, faDiagramProject, 'Power flow'],
];
const RIGHT_MENU: Tile[] = [
  [AMBER, faGear, 'Settings'],
  [BLUE, faBluetoothB, 'Bluetooth'],
  [BLUE, faTowerBroadcast, 'FM'],
  ['#2f3540', faFish, 'Aquarium'],
  [BLUE, faTv, 'HDMI'],
  ['#2f3540', faWifi, 'Wi-Fi'],
];

const write = createWriter("'Helvetica Neue', Arial, sans-serif", {
  color: WHITE,
});

/** The side of the car with its battery, then the menu of the settings. */
export function drawChargeScreen(): HTMLCanvasElement {
  return drawScreen((context) => {
    drawMenu(context, SCREEN.width - 82, RIGHT_MENU, 'All apps');
    context.strokeStyle = '#a7aeb8';
    context.lineWidth = 0.5;

    for (const [x, icon] of [
      [92, faFan],
      [112, faPlug],
    ] as const) {
      context.beginPath();
      context.arc(x, 20, 7, 0, 7);
      context.stroke();
      context.fillStyle = '#c6ccd4';
      drawIcon(context, icon, x, 20, 7);
    }
    context.save();
    context.translate(102, 54);
    drawCarSide(context);
    context.restore();
    write(context, 'Remaining battery', 104, 88, 5.2, { align: 'right' });
    write(context, '79', 109, 86.6, 10, { align: 'left', weight: 300 });
    write(context, '%', 122.5, 88.2, 5, { align: 'left' });
    write(context, 'Range', 104, 98.5, 5.2, { align: 'right' });
    write(context, '147 km', 109, 98.5, 5.6, { align: 'left' });
  });
}

/** The menu of the apps, then the map. */
export function drawNavigationScreen(): HTMLCanvasElement {
  return drawScreen((context) => {
    drawMenu(context, 0, LEFT_MENU, 'Safety      All apps');
    context.fillStyle = '#b9c0ca';
    [faSignal, faBluetoothB, faTowerBroadcast].forEach((icon, index) =>
      drawIcon(context, icon, 95 + 9 * index, 8.6, 5),
    );
    write(context, 'FM', 124, 8.8, 6, { align: 'left' });
    write(context, '15:24', 284, 8.8, 9, { align: 'right' });
    context.save();
    context.beginPath();
    context.rect(90, 18, 196, 76);
    context.clip();
    context.translate(90, 18);
    drawMap(context);
    context.restore();
    context.fillStyle = '#1a1d23';
    context.beginPath();
    context.roundRect(90, 98.5, 52, 9, 1.5);
    context.fill();
    context.fillStyle = WHITE;
    drawIcon(context, faChargingStation, 97, 103, 6);
    write(context, 'Find a station', 104, 103.3, 5, { align: 'left' });
    write(context, 'Range', 150, 103.5, 5, { align: 'left' });
    write(context, '147', 167, 102.6, 9, { align: 'left' });
    write(context, 'km', 184, 103.8, 5, { align: 'left' });
  });
}

/** In the middle of its own place, 130 mm long, with its battery in the floor. */
function drawCarSide(context: CanvasRenderingContext2D): void {
  const light = context.createLinearGradient(0, -26, 0, 15);
  light.addColorStop(0, '#8d9299');
  light.addColorStop(0.5, '#6e737a');
  light.addColorStop(1, '#14171a');
  context.fillStyle = '#050708';

  for (const x of [-40, 40]) {
    context.beginPath();
    context.arc(x, 12, 10.5, 0, 7);
    context.fill();
  }
  context.fillStyle = light;
  context.fill(
    new Path2D(
      'M-63 11C-65 4-63-3-55-6C-48-8.5-42-9-36-10C-29-16-20-22.5-9-24L30-26C38-26 46-25 52-23C54-22 54-20 52-18C57-13 62-9 63-3C64 3 63 8 61 12L52 13C51 5 46 1 40 1S29 5 28 13L-28 13C-29 5-34 1-40 1S-51 5-52 13Z',
    ),
  );
  context.fillStyle = '#0a0d10';
  context.fill(
    new Path2D(
      'M-31-10C-25-15.5-16-20.5-7-21L12-22V-11ZM15-22L33-23C39-23 43-19 47-12L15-11Z',
    ),
  );
  context.fillStyle = 'rgb(226 231 238 / 0.55)';
  context.fillRect(-24, 3, 46 * 0.79, 10);
  context.strokeStyle = '#eef1f5';
  context.lineWidth = 0.7;
  context.strokeRect(-25, 2, 48, 12);
  context.fillStyle = '#eef1f5';
  context.beginPath();
  context.moveTo(12, 16);
  context.lineTo(14.5, 20);
  context.lineTo(9.5, 20);
  context.fill();
}

/** 196 x 76 mm of streets. */
function drawMap(context: CanvasRenderingContext2D): void {
  const random = createRandom(21);
  const line = (points: number[][], color: string, width: number) => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    points.forEach(([x, y]) => context.lineTo(x, y));
    context.stroke();
  };
  const bend = (x: number, y: number) => [
    x + 5 * Math.sin(y / 17) + 0.16 * y,
    y + 4 * Math.sin(x / 26) - 0.13 * x + 12,
  ];

  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.fillStyle = '#2b3138';
  context.fillRect(0, 0, 196, 76);
  context.fillStyle = '#26382f';
  context.beginPath();
  context.ellipse(160, 62, 24, 13, -0.2, 0, 7);
  context.fill();
  context.fillStyle = '#25384c';
  context.beginPath();
  context.moveTo(0, 62);
  context.bezierCurveTo(30, 50, 44, 76, 70, 80);
  context.lineTo(0, 80);
  context.fill();

  for (let x = -20; x < 210; x += 9 + 7 * random()) {
    const from = random() > 0.6 ? 30 * random() : -10;
    line(
      [0, 1, 2, 3, 4, 5, 6].map((step) => bend(x, from + 16 * step)),
      '#4b535c',
      0.7,
    );
  }
  for (let y = -10; y < 110; y += 7 + 6 * random()) {
    const from = random() > 0.6 ? 90 * random() : -10;
    line(
      Array.from({ length: 14 }, (_, step) => bend(from + 16 * step, y)),
      '#4b535c',
      0.7,
    );
  }
  for (const y of [26, 66]) {
    line(
      Array.from({ length: 16 }, (_, step) => bend(-10 + 15 * step, y)),
      '#8a929b',
      1.5,
    );
  }
  for (const x of [52, 138]) {
    line(
      [0, 1, 2, 3, 4, 5, 6].map((step) => bend(x, -10 + 18 * step)),
      '#8a929b',
      1.5,
    );
  }
  const route = [
    [99, 90],
    ...[62, 54, 46].map((y) => bend(92, y + 8)),
    ...[92, 108, 124, 138].map((x) => bend(x, 46)),
    ...[36, 26, 14, 0].map((y) => bend(138, y)),
  ];
  line(route, '#16246b', 3.4);
  line(route, '#4468ff', 2.3);

  const [x, y] = bend(92, 60);
  context.fillStyle = '#3158fd';
  context.beginPath();
  context.arc(x, y, 5, 0, 7);
  context.fill();
  context.strokeStyle = WHITE;
  context.lineWidth = 0.8;
  context.stroke();
  context.save();
  context.translate(x, y);
  context.rotate(-Math.PI / 4);
  context.fillStyle = WHITE;
  drawIcon(context, faLocationArrow, 0, 0, 5);
  context.restore();

  context.fillStyle = '#1f6449';
  context.fillRect(0, 0, 196, 14);
  context.fillStyle = WHITE;
  drawIcon(context, faArrowTurnUp, 10, 7, 9);
  write(context, '100 m', 20, 7.4, 7.5, { align: 'left', weight: 500 });
  write(context, 'Garage road', 48, 7.4, 6.4, { align: 'left' });
  context.fillStyle = 'rgb(6 10 12 / 0.72)';
  context.fillRect(150, 62, 46, 14);
  write(context, '15:31', 156, 69.3, 6, { align: 'left' });
  write(context, '4.2 km', 191, 69.3, 6, { align: 'right' });
}

/** Two columns of apps, with a line of a color on top of each. */
function drawMenu(
  context: CanvasRenderingContext2D,
  left: number,
  tiles: Tile[],
  foot: string,
): void {
  const tile = { height: 27.4, width: 40.2 };
  const fill = (x: number, y: number, width: number, height: number) => {
    const gradient = context.createLinearGradient(0, y, 0, y + height);
    gradient.addColorStop(0, '#20242b');
    gradient.addColorStop(1, '#15181d');
    context.fillStyle = gradient;
    context.fillRect(x, y, width, height);
  };

  [faRotate, faDisplay, faArrowLeft].forEach((icon, index) => {
    fill(left + 27.2 * index, 0, 26.4, 10.6);
    context.fillStyle = '#c6ccd4';
    drawIcon(context, icon, left + 27.2 * index + 13.2, 5.4, 5);
  });
  tiles.forEach(([color, icon, label], index) => {
    const x = left + (index % 2) * (tile.width + 1.2);
    const y = 11.8 + Math.floor(index / 2) * (tile.height + 1.2);

    fill(x, y, tile.width, tile.height);
    context.fillStyle = color;
    context.fillRect(x, y, tile.width, 1.1);
    context.fillStyle = WHITE;
    drawIcon(context, icon, x + tile.width / 2, y + 11.4, 10.5);
    write(context, label, x + tile.width / 2, y + 21.8, 5.4);
  });
  fill(left, 97.6, 81.6, 12.4);
  write(context, foot, left + 43, 104, 5.4);
  context.fillStyle = WHITE;
  drawIcon(context, faTableCells, left + (foot.length > 10 ? 41 : 26), 104, 5);
}

/** From its top left corner. */
function drawScreen(draw: Draw): HTMLCanvasElement {
  const { height, width } = SCREEN;
  const scale = PICTURE_WIDTH / width;

  return drawPicture(
    PICTURE_WIDTH,
    Math.round(height * scale),
    scale,
    (context) => {
      context.translate(-width / 2, -height / 2);
      context.fillStyle = GROUND;
      context.fillRect(0, 0, width, height);
      draw(context);
    },
  );
}
