import {
  HONDA_E,
  MAZDA_MX5,
  TRIUMPH_STREET_TRIPLE,
  YAMAHA_XT500,
} from './engines';
import { EngineVoice, type MotorControls } from './EngineVoice';
import { MotorVoice } from './MotorVoice';

type MotorOptions = {
  /** Two motors with the same one would play the same noises. */
  seed: number;
  /** Its id. */
  vehicle: string;
};

// What a worklet has around it, which the types of the DOM leave out
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(
  name: string,
  processor: new (options: {
    processorOptions: MotorOptions;
  }) => AudioWorkletProcessor,
): void;

const VOICES: Record<string, (seed: number) => EngineVoice | MotorVoice> = {
  'honda-e': (seed: number) => new MotorVoice(HONDA_E, sampleRate, seed),
  'mazda-mx-5': (seed: number) => new EngineVoice(MAZDA_MX5, sampleRate, seed),
  'triumph-street-triple': (seed: number) =>
    new EngineVoice(TRIUMPH_STREET_TRIPLE, sampleRate, seed),
  'yamaha-xt500': (seed: number) =>
    new EngineVoice(YAMAHA_XT500, sampleRate, seed),
};

/** Plays a motor, with the controls it is sent. */
class MotorProcessor extends AudioWorkletProcessor {
  private controls: MotorControls = {
    isCut: false,
    isSeated: false,
    load: 0,
    speed: 0,
  };
  private readonly voice: EngineVoice | MotorVoice;

  constructor({
    processorOptions: { seed, vehicle },
  }: {
    processorOptions: MotorOptions;
  }) {
    super();
    this.voice = VOICES[vehicle](seed);
    this.port.onmessage = ({ data }: MessageEvent<MotorControls>) => {
      this.controls = data;
    };
  }

  process(_: Float32Array[][], [[output]]: Float32Array[][]): boolean {
    this.voice.render(output, this.controls);

    return true;
  }
}

registerProcessor('motor', MotorProcessor);
