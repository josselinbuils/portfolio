import { type Vehicle } from '../../../vehicles';
import { LAP_COUNT } from '../engine/Game';
import { formatTime } from './formatTime';
import { getMessage } from './getMessage';
import { getRank } from './getRank';
import { type RaceView } from './RaceSession';

export const PLATE_SIZE = { height: 480, width: 768 };

const CREAM = '#f3e9d2';
const INK = '#1d2b3a';
const MARGIN = 48;
const RED = '#a3161c';
const TEXT = "'Archivo Narrow', 'Arial Narrow', sans-serif";
const TITLE = "'League Gothic', 'Arial Narrow', sans-serif";

/** All what is written in a headset, without a view until the start. */
export function drawPlate(
  context: CanvasRenderingContext2D,
  vehicle: Vehicle,
  view?: RaceView,
): void {
  const { height, width } = PLATE_SIZE;
  const message = view && getMessage(view);
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    align: CanvasTextAlign = 'left',
    font = TEXT,
  ) => {
    context.font = `${font === TEXT ? 700 : 400} ${size}px ${font}`;
    context.textAlign = align;
    context.fillText(text, x, y);
  };
  const writeRows = (rows: [string, string][], top: number, step: number) => {
    for (const [index, [label, value]] of rows.entries()) {
      write(label, MARGIN, top + index * step, 40);
      write(value, width - MARGIN, top + index * step, 40, 'right');
    }
  };
  const writeBand = (text: string) => {
    context.fillStyle = RED;
    context.fillRect(MARGIN, height - 112, width - 2 * MARGIN, 72);
    context.fillStyle = CREAM;
    write(text, width / 2, height - 62, 40, 'center');
  };

  context.clearRect(0, 0, width, height);
  context.fillStyle = CREAM;
  context.beginPath();
  context.roundRect(0, 0, width, height, 26);
  context.fill();
  context.strokeStyle = INK;
  context.lineWidth = 7;
  context.beginPath();
  context.roundRect(13, 13, width - 26, height - 26, 16);
  context.stroke();
  context.fillStyle = INK;

  if (!view) {
    write(vehicle.name, MARGIN, 124, 100, 'left', TITLE);
    writeRows(
      [
        ['Right trigger', 'go'],
        ['Left trigger', 'brake'],
        ['Sticks', 'turn'],
      ],
      200,
      58,
    );
    writeBand('Pull the right trigger to start');
  } else if (message) {
    const isLong = message.length > 3;
    context.fillStyle = isLong ? RED : INK;
    write(
      message,
      width / 2,
      isLong ? 300 : 385,
      isLong ? 190 : 400,
      'center',
      TITLE,
    );
  } else if (view.ranking.some((racer) => isDone(racer, vehicle))) {
    write(
      `You finish ${getRank(view, vehicle)}`,
      MARGIN,
      112,
      88,
      'left',
      TITLE,
    );
    writeRows(
      view.ranking.map(({ finishTime, vehicle: { shortName } }) => [
        shortName,
        finishTime === undefined ? 'still racing' : formatTime(finishTime),
      ]),
      174,
      50,
    );
    writeBand('Press A or X to race again');
  } else {
    const { bestLap, laps, lapStart, speed, time } = view;

    write(getRank(view, vehicle), MARGIN, 188, 190, 'left', TITLE);
    write(speed.toFixed(), width - 168, 188, 190, 'right', TITLE);
    write('km/h', width - MARGIN, 188, 44, 'right');
    writeRows(
      [
        ['Lap', `${Math.max(laps, 0) + 1} of ${LAP_COUNT}`],
        ['Time', lapStart === undefined ? '–' : formatTime(time - lapStart)],
        ['Best', bestLap === undefined ? '–' : formatTime(bestLap)],
      ],
      288,
      64,
    );
  }
}

function isDone(
  { finishTime, vehicle }: RaceView['ranking'][number],
  visitorVehicle: Vehicle,
): boolean {
  return vehicle === visitorVehicle && finishTime !== undefined;
}
