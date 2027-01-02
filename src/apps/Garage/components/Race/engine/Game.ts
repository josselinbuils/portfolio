import { BARRIER_OFFSET, CIRCUIT, ROAD_HALF_WIDTH } from './circuit';
import { Contact } from './Contact';
import { type Controls, drive, getForce, type Motion } from './drive';
import { createMotorState, driveMotor, type MotorState } from './driveMotor';
import { type Figures, getDrag, getPush } from './figures';
import { normaliseAngle } from './normaliseAngle';
import { type LapPlan, planLap, planOffsets } from './planLap';
import { type Spot } from './Track';

/** Somebody who takes part in the race. */
export type Contender = Spot & {
  /** In seconds, once it has done a whole lap. */
  bestLap?: number;
  /** From 0 to 1, as the gas. */
  brake: number;
  /** The one of the visitor with the barrier, or of another one with the visitor. */
  contact: Contact;
  figures: Figures;
  /** In seconds. */
  finishTime?: number;
  gas: number;
  /** How many of them are done, negative before the line. */
  laps: number;
  /** When it crossed the line for the last time. */
  lapStart?: number;
  motion: Motion;
  motor: MotorState;
  /** Compared to the best it can do. */
  pace: number;
  plan: LapPlan;
  /** From the path of its plan, to leave room for the others. */
  shift: number;
};

/** Between the vehicle of the visitor and something else. */
export type Shock = {
  /** Of one against the other, in m/s. */
  speed: number;
  with: 'barrier' | 'vehicle';
};

export const LAP_COUNT = 3;

const COUNTDOWN = 3;
/** Between two vehicles at the start, in metres. */
const GRID_GAP = 9;
/** What a visitor is expected to do. */
const PLAYER_PACE = 0.84;
/** The one of the others, for a race that is not always the same. */
const PACE = { max: 0.92, min: 0.87 };
/** Of the visitor from the line, in metres. */
const START_DISTANCE = -4;
/** In seconds. */
const STEP = 1 / 120;

/** A race between all the vehicles, without anything of its display. */
export class Game {
  readonly contenders: Contender[];
  readonly player: Contender;
  /** In seconds, negative until the start. */
  time = -COUNTDOWN;

  get isWrongWay(): boolean {
    const { motion } = this.player;
    const { heading } = CIRCUIT.getPlace(this.player);

    return motion.speed > 2 && Math.cos(motion.heading - heading) < -0.3;
  }

  /** From the first one to the last one. */
  get ranking(): Contender[] {
    return this.contenders.toSorted((a, b) =>
      a.finishTime === undefined && b.finishTime === undefined
        ? b.distance - a.distance
        : (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity),
    );
  }

  private unspentTime = 0;

  constructor(
    allFigures: Figures[],
    playerIndex: number,
    private readonly onShock?: (shock: Shock) => void,
  ) {
    const offsets = planOffsets(CIRCUIT, ROAD_HALF_WIDTH - 1.2);

    this.contenders = allFigures.map((figures, index) => ({
      brake: 0,
      contact: new Contact(),
      distance: 0,
      figures,
      gas: 0,
      laps: 0,
      motion: { heading: 0, speed: 0, steer: 0, turnRate: 0, x: 0, z: 0 },
      motor: createMotorState(figures.drivetrain),
      offset: 0,
      pace:
        index === playerIndex
          ? PLAYER_PACE
          : PACE.min + (PACE.max - PACE.min) * Math.random(),
      plan: planLap(CIRCUIT, offsets, figures),
      shift: 0,
    }));
    this.player = this.contenders[playerIndex];
    this.placeOnGrid();
  }

  /** Goes on for a time in seconds. */
  play(time: number, controls: Controls): void {
    const { player } = this;
    this.unspentTime += time;

    if (player.finishTime === undefined) {
      player.brake = controls.brake;
      player.gas = controls.gas;
    }

    while (this.unspentTime >= STEP) {
      this.unspentTime -= STEP;
      this.time += STEP;

      if (this.time >= 0) {
        this.step(controls);
      }
      this.runMotors();
    }
  }

  private countLaps(contender: Contender): void {
    const laps = Math.floor(contender.distance / CIRCUIT.length);

    if (laps <= contender.laps) {
      return;
    }
    const { bestLap = Infinity, lapStart } = contender;

    if (lapStart !== undefined && contender.finishTime === undefined) {
      contender.bestLap = Math.min(bestLap, this.time - lapStart);
    }
    contender.laps = laps;
    contender.lapStart = this.time;

    if (laps === LAP_COUNT) {
      contender.finishTime = this.time;
    }
  }

  private drivePlayer(controls: Controls): void {
    const { player } = this;
    const { figures, motion } = player;

    drive(
      motion,
      controls,
      figures,
      Math.abs(player.offset) > ROAD_HALF_WIDTH,
      STEP,
    );
    Object.assign(player, CIRCUIT.locate(motion, player.distance));

    const { heading } = CIRCUIT.getPlace(player);
    const angle = motion.heading - heading;
    const reach =
      (figures.width * Math.abs(Math.cos(angle)) +
        figures.length * Math.abs(Math.sin(angle))) /
      2;
    const excess = Math.abs(player.offset) + reach - BARRIER_OFFSET;

    if (excess > 0) {
      this.touch(player, 'barrier', getDrift(player));
      this.push(player, {
        distance: 0,
        offset: -excess * Math.sign(player.offset),
      });
      // It slides along the barrier, which turns it
      motion.speed *= 1 - 0.06 * Math.abs(Math.sin(angle));
      motion.heading -= 0.03 * Math.sin(2 * angle);
    }
  }

  /** Another one in front, that has to be avoided. */
  private findBlocker(contender: Contender): Contender | undefined {
    const range = 8 + contender.motion.speed * 0.7;

    return this.contenders.find((other) => {
      const gap = getLapGap(contender, other);
      return other !== contender && gap > 0 && gap < range;
    });
  }

  /** As the other ones are driven, without any mistake. */
  private followPlan(contender: Contender): void {
    const { figures, motion } = contender;
    const plan = readPlan(contender);
    const blocker = this.findBlocker(contender);
    const room = ROAD_HALF_WIDTH - figures.width / 2;
    let wantedShift = 0;

    if (blocker) {
      const side = blocker.offset > 0 ? -1 : 1;
      wantedShift =
        blocker.offset +
        side * ((figures.width + blocker.figures.width) / 2 + 0.8) -
        plan.offset;
    }
    contender.shift = approach(
      contender.shift,
      wantedShift,
      Math.min(0.15 * motion.speed, 2.6) * STEP,
    );
    const offset = clamp(plan.offset + contender.shift, room);
    const wantedSpeed =
      plan.speed * (contender.finishTime === undefined ? contender.pace : 0.6);

    const push = getPush(figures, motion.speed);
    const force = getForce(figures, false);
    const speed = approach(
      motion.speed,
      wantedSpeed,
      STEP * (motion.speed < wantedSpeed ? push : force),
    );
    const effort =
      (speed - motion.speed) / STEP + getDrag(figures, motion.speed);

    contender.brake = Math.min(Math.max(-effort / force, 0), 1);
    contender.gas = Math.min(Math.max(effort / push, 0), 1);
    motion.speed = speed;
    const stride = motion.speed * STEP * plan.strideRatio;
    const drift = stride > 0 ? (offset - contender.offset) / stride : 0;

    contender.distance += stride;
    contender.offset = offset;

    const { heading, x, z } = CIRCUIT.getPlace(contender);
    const turn = normaliseAngle(motion.heading - heading + Math.atan(drift));

    motion.heading -= turn * 0.08;
    motion.turnRate += ((turn * 0.08) / STEP - motion.turnRate) * 0.08;
    motion.x = x;
    motion.z = z;
  }

  /**
   * The visitor starts at the line, the slower ones in front of it and the
   * faster ones behind it: they should all arrive together.
   */
  private placeOnGrid(): void {
    const raceDistance = LAP_COUNT * CIRCUIT.length;
    const getLapTime = ({ pace, plan }: Contender) => plan.duration / pace;
    const playerLapTime = getLapTime(this.player);

    for (const contender of this.contenders) {
      contender.distance =
        START_DISTANCE +
        raceDistance * (1 - playerLapTime / getLapTime(contender));
    }
    const grid = this.contenders.toSorted((a, b) => a.distance - b.distance);
    const playerPlace = grid.indexOf(this.player);

    for (let place = playerPlace + 1; place < grid.length; place++) {
      grid[place].distance = Math.max(
        grid[place].distance,
        grid[place - 1].distance + GRID_GAP,
      );
    }
    for (let place = playerPlace - 1; place >= 0; place--) {
      grid[place].distance = Math.min(
        grid[place].distance,
        grid[place + 1].distance - GRID_GAP,
      );
    }
    grid.forEach((contender, place) => {
      contender.laps = Math.floor(contender.distance / CIRCUIT.length);
      contender.offset = place % 2 ? 2 : -2;
      contender.shift = contender.offset - readPlan(contender).offset;
      Object.assign(contender.motion, CIRCUIT.getPlace(contender));
    });
  }

  private push(contender: Contender, { distance, offset }: Spot): void {
    const { motion } = contender;
    const before = CIRCUIT.getPlace(contender);

    contender.distance += distance;
    contender.offset += offset;
    contender.shift += offset;

    const after = CIRCUIT.getPlace(contender);
    motion.x += after.x - before.x;
    motion.z += after.z - before.z;
  }

  private runMotors(): void {
    for (const contender of this.contenders) {
      const { figures, gas, motion, motor } = contender;

      contender.motor = driveMotor(
        motor,
        figures.drivetrain,
        { gas, isWaiting: this.time < 0, pace: motion.speed },
        STEP,
      );
    }
  }

  /** Two vehicles cannot be at the same place. */
  private separate(): void {
    for (const back of this.contenders) {
      for (const front of this.contenders) {
        const gap = getLapGap(back, front);

        if (back === front || gap < 0) {
          continue;
        }
        const side = front.offset - back.offset;
        const overlap = (back.figures.length + front.figures.length) / 2 - gap;
        const sideOverlap =
          (back.figures.width + front.figures.width) / 2 - Math.abs(side);

        if (overlap <= 0 || sideOverlap <= 0) {
          continue;
        }
        const isAside = sideOverlap < overlap;

        if (back === this.player || front === this.player) {
          this.touch(
            back === this.player ? front : back,
            'vehicle',
            isAside
              ? getDrift(back) - getDrift(front)
              : back.motion.speed - front.motion.speed,
          );
        }
        if (isAside) {
          const offset = (Math.sign(side) || 1) * (sideOverlap / 2);
          this.push(back, { distance: 0, offset: -offset });
          this.push(front, { distance: 0, offset });
        } else {
          this.push(back, { distance: -overlap, offset: 0 });
          back.motion.speed = Math.min(
            back.motion.speed,
            front.motion.speed * 0.95,
          );
        }
      }
    }
  }

  private step(controls: Controls): void {
    for (const contender of this.contenders) {
      if (contender === this.player && contender.finishTime === undefined) {
        this.drivePlayer(controls);

        if (contender.distance >= LAP_COUNT * CIRCUIT.length) {
          contender.shift = contender.offset - readPlan(contender).offset;
        }
      } else {
        this.followPlan(contender);
      }
      this.countLaps(contender);
    }
    this.separate();
  }

  private touch(
    { contact }: Contender,
    what: Shock['with'],
    gap: number,
  ): void {
    const speed = Math.abs(gap);

    if (contact.touch(this.time, speed)) {
      this.onShock?.({ speed, with: what });
    }
  }
}

function approach(value: number, wanted: number, step: number): number {
  return value + clamp(wanted - value, step);
}

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, -max), max);
}

/** How fast it goes towards a side of the road, in m/s. */
function getDrift(contender: Contender): number {
  const { heading, speed } = contender.motion;
  return speed * Math.sin(heading - CIRCUIT.getPlace(contender).heading);
}

/** How far in front of another one a contender is on the road, whatever their laps are. */
function getLapGap(from: Spot, to: Spot): number {
  const gap = (to.distance - from.distance) / CIRCUIT.length;
  return (gap - Math.round(gap)) * CIRCUIT.length;
}

/** What the plan of a contender tells where it is. */
function readPlan({ distance, plan }: Contender) {
  const { length } = plan.speeds;
  const position = distance / CIRCUIT.stepLength;
  const step = Math.floor(position);
  const start = ((step % length) + length) % length;
  const end = (start + 1) % length;
  const mix = (values: number[]) =>
    values[start] + (values[end] - values[start]) * (position - step);

  return {
    offset: mix(plan.offsets),
    speed: mix(plan.speeds),
    /** Of the progress along the middle of the road. */
    strideRatio: CIRCUIT.stepLength / plan.strides[start],
  };
}
