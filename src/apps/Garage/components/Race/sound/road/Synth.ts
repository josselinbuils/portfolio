import { Noise } from '../Noise';

/** Of the softest filters, which do not ring. */
const SOFT = -3;

/** What the sounds of the road are made of. */
export class Synth {
  private readonly random: Noise;

  /** Without the same seed, two sounds do not have the same noises. */
  constructor(
    private readonly context: BaseAudioContext,
    private readonly noises: { clicks: AudioBuffer; hiss: AudioBuffer },
    seed: number,
  ) {
    this.random = new Noise(seed);
  }

  /** Small shocks, one after the other. */
  click(): AudioNode {
    return this.repeat(this.noises.clicks);
  }

  filter(
    source: AudioNode,
    type: BiquadFilterType,
    frequency: number,
    Q = SOFT,
    gain = 0,
  ): AudioNode {
    return source.connect(
      new BiquadFilterNode(this.context, { frequency, gain, Q, type }),
    );
  }

  mix(...sources: [source: AudioNode, gain: number][]): AudioNode {
    const sum = new GainNode(this.context);

    for (const [source, gain] of sources) {
      source.connect(new GainNode(this.context, { gain })).connect(sum);
    }
    return sum;
  }

  /** A white noise, never the same one. */
  noise(): AudioNode {
    return this.repeat(this.noises.hiss);
  }

  /** Makes a thing ring, which fades out in a number of its own vibrations. */
  ring(source: AudioNode, notes: number[], vibrations: number): AudioNode {
    return this.mix(
      ...notes.map((note): [AudioNode, number] => [
        this.filter(source, 'bandpass', note, Math.PI * vibrations),
        1,
      ]),
    );
  }

  /** Starts a sound then lets it fade out, in seconds. */
  strike(
    source: AudioNode,
    {
      attack,
      decay,
      hold = 0,
    }: { attack: number; decay: number; hold?: number },
  ): AudioNode {
    const node = new GainNode(this.context, { gain: 0 });

    node.gain
      .linearRampToValueAtTime(1, attack)
      .setTargetAtTime(0, attack + hold, decay);

    return source.connect(node);
  }

  /** With the gain of each of its harmonics. In a loop, it has to be there a whole number of times. */
  tone(frequency: number, harmonics: number[]): AudioNode {
    const source = new OscillatorNode(this.context, {
      frequency,
      periodicWave: new PeriodicWave(this.context, { imag: [0, ...harmonics] }),
    });
    source.start();

    return source;
  }

  /** Changes the level of a sound at random, by a share of it. */
  tremble(source: AudioNode, frequency: number, share: number): AudioNode {
    const node = new GainNode(this.context);
    this.wander(node.gain, frequency, share);

    return source.connect(node);
  }

  /** Changes the pitch of a sound at random, by a share of it. */
  waver(source: AudioNode, frequency: number, share: number): AudioNode {
    const node = new DelayNode(this.context, { delayTime: 0.02 });
    this.wander(node.delayTime, frequency, share / (Math.PI * frequency));

    return source.connect(node);
  }

  private repeat(buffer: AudioBuffer): AudioNode {
    const source = new AudioBufferSourceNode(this.context, {
      buffer,
      loop: true,
    });
    source.start(0, Math.abs(this.random.next()) * buffer.duration);

    return source;
  }

  /** Adds something slow to a value, of a given size. */
  private wander(param: AudioParam, frequency: number, size: number): void {
    const { sampleRate } = this.context;
    /** What is left of the noise under the frequency. */
    const level = Math.sqrt((2 * frequency) / sampleRate / 3);

    this.mix([
      this.filter(this.noise(), 'lowpass', frequency),
      size / level,
    ]).connect(param);
  }
}
