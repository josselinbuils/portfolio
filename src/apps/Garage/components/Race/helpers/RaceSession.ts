import { type Size } from '@/platform/interfaces/Size';

import { type Vehicle } from '../../../vehicles';
import { type Controls } from '../engine/drive';
import { Game } from '../engine/Game';
import { ALL_RACERS } from '../racers';
import { RaceScene, type Viewpoint } from './RaceScene';

export type RaceView = {
  /** In seconds, as the other times. */
  bestLap?: number;
  isWrongWay: boolean;
  laps: number;
  /** When the current lap started. */
  lapStart?: number;
  /** From the first one to the last one. */
  ranking: RankedRacer[];
  /** In km/h. */
  speed: number;
  /** Negative until the start. */
  time: number;
};

export type RankedRacer = {
  finishTime?: number;
  /** In front of the visitor, in metres. */
  lead: number;
  vehicle: Vehicle;
  x: number;
  z: number;
};

/** Slower computers see a slower race. */
const MAX_FRAME_TIME = 0.05;
/** From the back of a vehicle that is not being driven, in radians. */
const START_ANGLE = 0.7;
/** Around a vehicle that is not being driven, in radians per second. */
const TURN_SPEED = 0.22;
const VIEW_INTERVAL = 0.08;

/** Runs the races of a vehicle, one after the other. */
export class RaceSession {
  private angle = START_ANGLE;
  private controls: Controls = { brake: 0, gas: 0, steer: 0 };
  private frameId = 0;
  private game: Game;
  private isInside = false;
  private isStarted = false;
  private lastFrameTime?: number;
  private lastViewTime = 0;

  private get viewpoint(): Viewpoint {
    if (this.game.player.finishTime !== undefined) {
      return this.angle;
    }
    if (this.isInside) {
      return 'inside';
    }
    return this.isStarted ? 'behind' : this.angle;
  }

  private constructor(
    private readonly scene: RaceScene,
    private readonly vehicle: Vehicle,
    private readonly onView: (view: RaceView) => void,
  ) {
    this.game = this.createGame();
  }

  static async open(
    container: HTMLElement,
    vehicle: Vehicle,
    onView: (view: RaceView) => void,
  ): Promise<RaceSession> {
    return new RaceSession(
      await RaceScene.open(container, ALL_RACERS),
      vehicle,
      onView,
    );
  }

  dispose(): void {
    this.pause();
    this.scene.dispose();
  }

  pause(): void {
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.lastFrameTime = undefined;
  }

  resume(): void {
    this.frameId ||= requestAnimationFrame(this.drawFrame);
  }

  setControls(controls: Partial<Controls>): void {
    this.controls = { ...this.controls, ...controls };
  }

  /** Whether the visitor drives from the seat of the car. */
  setInside(isInside: boolean): void {
    this.isInside = isInside;

    if (isInside) {
      this.scene.loadCabin(this.vehicle).catch(console.error);
    }
  }

  setSize(size: Size): void {
    this.scene.setSize(size);
    this.scene.draw(this.game, 0, this.viewpoint);
  }

  start(): void {
    if (this.isStarted) {
      this.game = this.createGame();
    }
    this.isStarted = true;
    this.angle = START_ANGLE;
    this.lastViewTime = 0;
    this.resume();
  }

  private createGame(): Game {
    return new Game(
      ALL_RACERS.map(({ figures }) => figures),
      ALL_RACERS.findIndex(({ vehicle }) => vehicle === this.vehicle),
    );
  }

  private readonly drawFrame = (now: number): void => {
    const time = Math.min(
      (now - (this.lastFrameTime ?? now)) / 1000,
      MAX_FRAME_TIME,
    );
    this.lastFrameTime = now;
    this.frameId = requestAnimationFrame(this.drawFrame);

    if (this.isStarted) {
      this.game.play(time, this.controls);
    }
    if (typeof this.viewpoint === 'number') {
      this.angle += TURN_SPEED * time;
    }
    this.scene.draw(this.game, time, this.viewpoint);

    if (now - this.lastViewTime > VIEW_INTERVAL * 1000) {
      this.lastViewTime = now;
      this.onView(this.getView());
    }
  };

  private getView(): RaceView {
    const { contenders, isWrongWay, player, ranking, time } = this.game;
    const { bestLap, distance, laps, lapStart, motion } = player;

    return {
      bestLap,
      isWrongWay,
      laps,
      lapStart,
      ranking: ranking.map((contender) => ({
        finishTime: contender.finishTime,
        lead: contender.distance - distance,
        vehicle: ALL_RACERS[contenders.indexOf(contender)].vehicle,
        x: contender.motion.x,
        z: contender.motion.z,
      })),
      speed: Math.abs(motion.speed) * 3.6,
      time,
    };
  }
}
