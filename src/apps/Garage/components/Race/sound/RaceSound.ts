import { type Vector3 } from 'three';

import { type Vehicle } from '../../../vehicles';
import { type Game, type Shock } from '../engine/Game';
import { type Point } from '../engine/Track';
import { ALL_RACERS } from '../racers';
import motorUrl from './motor/motor.worklet.ts?worker&url';
import { Place } from './Place';
import { getShockSounds } from './road/getShockSounds';
import { getStartSound } from './road/getStartSound';
import { type Listener } from './road/roadSounds';
import { SAMPLE_RATE, type Shot, type Sounds } from './road/sounds';
import { VehicleSound } from './VehicleSound';

/** In seconds, for the sound not to be cut in the middle of a wave. */
const FADE_TIME = 0.015;
/** In milliseconds. */
const SUSPEND_DELAY = 100;

/** What is heard of the races. */
export class RaceSound {
  private readonly context = new AudioContext({ sampleRate: SAMPLE_RATE });
  private game?: Game;
  private isPlaying = false;
  private lastTime = -Infinity;
  private listener: Listener = 'outside';
  private readonly output = new GainNode(this.context, { gain: 0 });
  private sounds?: Sounds;
  private suspendTimer?: number;
  /** Without a place for the one of the visitor. */
  private vehicles: { place?: Place; sound: VehicleSound }[] = [];

  /** To call in a click: browsers refuse any sound before one. */
  constructor(vehicle: Vehicle, sounds: Promise<Sounds>) {
    const { context, output } = this;
    // It holds back a shock over a motor at full throttle
    const limiter = new DynamicsCompressorNode(context, {
      attack: 0.001,
      knee: 6,
      ratio: 20,
      release: 0.2,
      threshold: -9,
    });
    output.connect(limiter).connect(context.destination);
    this.setPlaying(true);
    document.addEventListener('visibilitychange', this.hide);
    this.load(vehicle, sounds).catch(console.error);
  }

  dispose(): void {
    document.removeEventListener('visibilitychange', this.hide);
    clearTimeout(this.suspendTimer);
    this.context.close().catch(console.error);
  }

  playShock(shock: Shock): void {
    const variation = 2 * Math.random() - 1;

    for (const shot of getShockSounds(shock, this.listener, variation)) {
      this.playShot(shot);
    }
  }

  /** A silent sound costs as much as a loud one, unless it is suspended. */
  setPlaying(isPlaying: boolean): void {
    const { context, output } = this;

    if (isPlaying === this.isPlaying) {
      return;
    }
    this.isPlaying = isPlaying;
    clearTimeout(this.suspendTimer);
    output.gain.setTargetAtTime(
      isPlaying ? 1 : 0,
      context.currentTime,
      FADE_TIME,
    );
    if (isPlaying) {
      context.resume().catch(console.error);
    } else {
      this.suspendTimer = window.setTimeout(() => {
        context.suspend().catch(console.error);
      }, SUSPEND_DELAY);
    }
  }

  /** The place of a point is the one seen by the listener. */
  update(
    game: Game,
    listener: Listener,
    getPlace: (point: Point) => Vector3,
  ): void {
    const { contenders, time } = game;
    const startSound = getStartSound(
      game === this.game ? this.lastTime : -Infinity,
      time,
    );
    this.game = game;
    this.lastTime = time;
    this.listener = listener;

    if (!this.isPlaying) {
      return;
    }
    if (startSound) {
      this.playShot(startSound);
    }
    this.vehicles.forEach(({ place, sound }, index) => {
      const contender = contenders[index];

      sound.update(
        contender,
        place ? 'outside' : listener,
        !place && contender.contact.isOn(time),
      );
      place?.move(getPlace(contender.motion), listener === 'cabin');
    });
  }

  /** Without any picture to go on with. */
  private readonly hide = (): void => {
    if (document.hidden) {
      this.setPlaying(false);
    }
  };

  private async load(
    vehicle: Vehicle,
    soundsPromise: Promise<Sounds>,
  ): Promise<void> {
    const { context, output } = this;
    const sounds = await soundsPromise;

    this.sounds = sounds;
    await context.audioWorklet.addModule(motorUrl);
    this.vehicles = ALL_RACERS.map((racer, index) => {
      const isPlayer = racer.vehicle === vehicle;
      const place = isPlayer ? undefined : new Place(context, output);
      const sound = new VehicleSound(
        context,
        sounds,
        racer,
        { isPlayer, seed: index + 1 },
        place?.input ?? output,
      );
      return { place, sound };
    });
  }

  private playShot({ cutoff, gain, name, rate }: Shot): void {
    const { context, isPlaying, output, sounds } = this;

    // Otherwise it would wait for the next time something is heard
    if (!isPlaying || !sounds) {
      return;
    }
    const source = new AudioBufferSourceNode(context, {
      buffer: sounds[name],
      playbackRate: rate,
    });
    source
      .connect(
        new BiquadFilterNode(context, { frequency: cutoff, type: 'lowpass' }),
      )
      .connect(new GainNode(context, { gain }))
      .connect(output);
    source.start();
  }
}
