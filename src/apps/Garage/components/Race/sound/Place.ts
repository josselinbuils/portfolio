import { type Vector3 } from 'three';

/** What the body of a car lets in. */
const INSIDE = { cutoff: 900, gain: 0.25 };
const OUTSIDE = { cutoff: 20_000, gain: 1 };
/** In metres, up to which another vehicle is as loud as the one of the visitor. */
const NEAR = 6;
/** In m/s. */
const SOUND_SPEED = 343;
/** Of a sound right on a side: the other ear still hears it. */
const SIDE_PAN = 0.8;
/** In seconds, how long a sound takes to follow. */
const MOVE_TIME = 0.05;

/** Puts a sound somewhere around the listener. */
export class Place {
  /** What the sound has to be connected to. */
  readonly input: GainNode;

  private readonly air: BiquadFilterNode;
  /** As its length changes with the distance, so does the pitch of what passes by. */
  private readonly delay: DelayNode;
  private readonly pan: StereoPannerNode;

  constructor(
    private readonly context: AudioContext,
    output: AudioNode,
  ) {
    this.input = new GainNode(context, { gain: 0 });
    this.air = new BiquadFilterNode(context, { type: 'lowpass' });
    this.delay = new DelayNode(context, { maxDelayTime: 3 });
    this.pan = new StereoPannerNode(context);
    this.input
      .connect(this.air)
      .connect(this.delay)
      .connect(this.pan)
      .connect(output);
  }

  /** In metres to the right of the listener, upwards and backwards. */
  move(place: Vector3, isInCar: boolean): void {
    const { air, context, delay, input, pan } = this;
    const { cutoff, gain } = isInCar ? INSIDE : OUTSIDE;
    const distance = place.length();
    const reach = Math.max(distance, NEAR);
    const values: [AudioParam, number][] = [
      [air.frequency, Math.min(1.5e6 / Math.max(distance, 75), cutoff)],
      [delay.delayTime, distance / SOUND_SPEED],
      [input.gain, (gain * NEAR) / reach],
      [pan.pan, (SIDE_PAN * place.x) / reach],
    ];

    for (const [param, value] of values) {
      param.setTargetAtTime(value, context.currentTime, MOVE_TIME);
    }
  }
}
