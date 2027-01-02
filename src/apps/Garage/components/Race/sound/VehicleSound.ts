import { ROAD_HALF_WIDTH } from '../engine/circuit';
import { getForce } from '../engine/drive';
import { type Contender } from '../engine/Game';
import { type Racer } from '../racers';
import {
  createRoadSounds,
  type Listener,
  setRoadSounds,
  SMOOTHING,
} from './road/roadSounds';
import {
  LOOP_NAMES,
  type LoopName,
  type Sounds,
  type Voice,
} from './road/sounds';

type Loop = {
  name: LoopName;
  params: Record<keyof Voice, AudioParam>;
};

/** Of an electric vehicle when it is driven: it would be lost among the others. */
const ELECTRIC_GAIN = 2;
/** What is heard of the others over their motor. */
const OTHERS_LOOPS = new Set<LoopName>(['squeal', 'tyres']);

/** What is heard of a vehicle: its motor, and what it does on the road. */
export class VehicleSound {
  private readonly gain: GainNode;
  private readonly loops: Loop[];
  private readonly motor: AudioWorkletNode;
  private readonly voices: Record<LoopName, Voice> = createRoadSounds();

  constructor(
    private readonly context: AudioContext,
    sounds: Sounds,
    { figures, vehicle }: Racer,
    { isPlayer, seed }: { isPlayer: boolean; seed: number },
    output: AudioNode,
  ) {
    const isElectric = figures.drivetrain.idle === 0;

    this.gain = new GainNode(context, {
      gain: isPlayer && isElectric ? ELECTRIC_GAIN : 1,
    });
    this.motor = new AudioWorkletNode(context, 'motor', {
      numberOfInputs: 0,
      outputChannelCount: [1],
      processorOptions: { seed, vehicle: vehicle.id },
    });
    this.motor.connect(this.gain).connect(output);
    this.loops = LOOP_NAMES.filter(
      (name) => isPlayer || OTHERS_LOOPS.has(name),
    ).map((name) => this.createLoop(name, sounds[name]));
  }

  update(
    { brake, figures, motion, motor, offset }: Contender,
    listener: Listener,
    isScraping: boolean,
  ): void {
    const { context, loops, voices } = this;
    const { speed, turnRate } = motion;
    const { isCut, load, speed: motorSpeed } = motor;
    const isOnGrass = Math.abs(offset) > ROAD_HALF_WIDTH;

    this.motor.port.postMessage({
      isCut,
      isSeated: listener !== 'outside',
      load,
      speed: motorSpeed,
    });
    setRoadSounds(
      voices,
      {
        brake,
        isBike: figures.width < 1,
        isOnGrass,
        isScraping,
        load: Math.abs(turnRate * speed) / getForce(figures, isOnGrass),
        speed,
      },
      listener,
    );
    for (const { name, params } of loops) {
      for (const key of ['cutoff', 'gain', 'rate'] as const) {
        params[key].setTargetAtTime(
          voices[name][key],
          context.currentTime,
          SMOOTHING[name],
        );
      }
    }
  }

  private createLoop(name: LoopName, buffer: AudioBuffer): Loop {
    const { context } = this;
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    const filter = new BiquadFilterNode(context, { Q: -3, type: 'lowpass' });
    const gain = new GainNode(context, { gain: 0 });

    source.connect(filter).connect(gain).connect(this.gain);
    // Two vehicles would otherwise make the same noise
    source.start(0, Math.random() * buffer.duration);

    return {
      name,
      params: {
        cutoff: filter.frequency,
        gain: gain.gain,
        rate: source.playbackRate,
      },
    };
  }
}
