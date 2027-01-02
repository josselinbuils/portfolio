import { type Size } from '@/platform/interfaces/Size';

import { type Vehicle } from '../../../vehicles';
import { type Controls } from '../engine/drive';
import { Game } from '../engine/Game';
import { ALL_RACERS } from '../racers';
import { RaceSound } from '../sound/RaceSound';
import { renderSounds } from '../sound/road/renderSounds';
import { getVrControls } from './getVrControls';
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
  private game: Game;
  private isInside = false;
  private isMuted = false;
  private isStarted = false;
  private lastFrameTime?: number;
  private lastViewTime = 0;
  /** From the first race. */
  private sound?: RaceSound;
  private readonly sounds = renderSounds();
  /** As long as the visitor has the headset on. */
  private vrSession?: XRSession;

  private get viewpoint(): Viewpoint {
    if (this.game.player.finishTime !== undefined && !this.vrSession) {
      return this.angle;
    }
    if (this.isInside || this.vrSession) {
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
    isInside: boolean,
    onView: (view: RaceView) => void,
  ): Promise<RaceSession> {
    const session = new RaceSession(
      await RaceScene.open(container, ALL_RACERS),
      vehicle,
      onView,
    );
    await session.setInside(isInside);

    return session;
  }

  dispose(): void {
    this.leaveVr();
    this.pause();
    this.scene.dispose();
    this.sound?.dispose();
  }

  leaveVr(): void {
    this.vrSession?.end().catch(console.error);
  }

  pause(): void {
    this.scene.setDrawFrame(null);
    this.sound?.setPlaying(false);
    this.lastFrameTime = undefined;
  }

  /** In a headset, until the visitor leaves: it is then ready for another race. */
  async playInVr(onLeave: () => void): Promise<void> {
    this.openSound();
    const session = await navigator.xr!.requestSession('immersive-vr');

    session.addEventListener('end', () => {
      this.vrSession = undefined;
      this.lastFrameTime = undefined;
      this.isStarted = false;
      this.game = this.createGame();
      onLeave();
    });
    try {
      await this.scene.loadCabin(this.vehicle);
      await this.scene.enterVr(session, this.vehicle);
    } catch (error) {
      await session.end();
      throw error;
    }
    this.vrSession = session;
    this.lastFrameTime = undefined;
  }

  resume(): void {
    this.scene.setDrawFrame(this.drawFrame);
  }

  setControls(controls: Partial<Controls>): void {
    this.controls = { ...this.controls, ...controls };
  }

  /** Whether the visitor drives from the seat of the car. Resolves once it can be seen from there. */
  async setInside(isInside: boolean): Promise<void> {
    this.isInside = isInside;

    if (isInside) {
      await this.scene.loadCabin(this.vehicle).catch(console.error);
    }
  }

  setMuted(isMuted: boolean): void {
    this.isMuted = isMuted;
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
    this.scene.centerVr();
    this.openSound();
    this.resume();
  }

  private createGame(): Game {
    return new Game(
      ALL_RACERS.map(({ figures }) => figures),
      ALL_RACERS.findIndex(({ vehicle }) => vehicle === this.vehicle),
      (shock) => this.sound?.playShock(shock),
    );
  }

  private readonly drawFrame = (now: number): void => {
    const isStopped = this.vrSession?.visibilityState === 'visible-blurred';
    // Everything waits behind the menu of a headset
    const time = isStopped
      ? 0
      : Math.min((now - (this.lastFrameTime ?? now)) / 1000, MAX_FRAME_TIME);
    this.lastFrameTime = now;

    if (this.vrSession) {
      this.playVrFrame(this.vrSession, time);
    } else if (this.isStarted) {
      this.game.play(time, this.controls);
    }
    if (typeof this.viewpoint === 'number') {
      this.angle += TURN_SPEED * time;
    }
    this.scene.draw(this.game, time, this.viewpoint);
    this.updateSound(!isStopped);

    if (now - this.lastViewTime > VIEW_INTERVAL * 1000) {
      const view = this.getView();

      this.lastViewTime = now;
      this.onView(view);
      this.scene.showInVr(this.isStarted ? view : undefined);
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

  /** In the click that starts a race. */
  private openSound(): void {
    this.sound ??= new RaceSound(this.vehicle, this.sounds);
  }

  /** With the controllers, or still with the keyboard. */
  private playVrFrame(session: XRSession, time: number): void {
    const { isAgainPressed, ...controls } = getVrControls(session.inputSources);
    const { brake, gas, steer } = this.controls;
    const allControls = {
      brake: Math.max(brake, controls.brake),
      gas: Math.max(gas, controls.gas),
      steer: steer || controls.steer,
    };
    const isFinished = this.game.player.finishTime !== undefined;

    if (this.isStarted ? isFinished && isAgainPressed : allControls.gas > 0.5) {
      this.start();
    }
    if (this.isStarted) {
      this.game.play(time, allControls);
    }
  }

  private updateSound(isPlaying: boolean): void {
    const { game, isMuted, isStarted, scene, sound, viewpoint } = this;
    const isInCar = this.vehicle.cabin !== undefined;

    sound?.setPlaying(isPlaying && isStarted && !isMuted);
    sound?.update(
      game,
      viewpoint === 'inside' ? (isInCar ? 'cabin' : 'helmet') : 'outside',
      (point) => scene.locate(point),
    );
  }
}
