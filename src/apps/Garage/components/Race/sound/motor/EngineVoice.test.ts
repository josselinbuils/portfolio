import { describe, expect, it } from 'vitest';

import {
  type EngineFigures,
  HONDA_E,
  MAZDA_MX5,
  TRIUMPH_STREET_TRIPLE,
  YAMAHA_XT500,
} from './engines';
import { EngineVoice, type MotorControls } from './EngineVoice';
import { MotorVoice } from './MotorVoice';

describe('EngineVoice', () => {
  const RATE = 24_000;
  const ENGINES: [string, EngineFigures][] = [
    ['MX-5', MAZDA_MX5],
    ['Street Triple', TRIUMPH_STREET_TRIPLE],
    ['XT500', YAMAHA_XT500],
  ];
  const VOICES: [string, () => EngineVoice | MotorVoice][] = [
    ...ENGINES.map(([name, figures]): [string, () => EngineVoice] => [
      name,
      () => new EngineVoice(figures, RATE),
    ]),
    ['e', () => new MotorVoice(HONDA_E, RATE)],
  ];

  function play(
    voice: EngineVoice | MotorVoice,
    duration: number,
    controls: Partial<MotorControls>,
  ): Float32Array {
    const block = new Float32Array(120);
    const sound = new Float32Array(Math.round(duration * RATE));

    for (let index = 0; index < sound.length; index += block.length) {
      voice.render(block, {
        isCut: false,
        isSeated: false,
        load: 0,
        speed: 0,
        ...controls,
      });
      sound.set(block, index);
    }
    return sound;
  }

  function getLevel(sound: Float32Array): number {
    return Math.sqrt(
      sound.reduce((sum, value) => sum + value ** 2, 0) / sound.length,
    );
  }

  /** How strong a frequency is. */
  function getTone(sound: Float32Array, frequency: number): number {
    let cosine = 0;
    let sine = 0;

    sound.forEach((value, index) => {
      const angle = (2 * Math.PI * frequency * index) / RATE;

      cosine += value * Math.cos(angle);
      sine += value * Math.sin(angle);
    });
    return Math.hypot(cosine, sine) / sound.length;
  }

  it.each(VOICES)('keeps the %s under control', (_, createVoice) => {
    const voice = createVoice();
    const sounds = [0, 9000, 300, 14_000, 1000, 12_650].map((speed, index) =>
      play(voice, 0.4, {
        isCut: index === 3,
        isSeated: index % 2 > 0,
        load: index % 3 ? 1 : -0.3,
        speed,
      }),
    );

    for (const sound of sounds) {
      expect(sound.every((value) => Math.abs(value) < 1)).toBe(true);
    }
  });

  it.each(VOICES)('forgets a wrong value given to the %s', (_, createVoice) => {
    const voice = createVoice();
    const usual = { load: 0.5, speed: 4000 };

    play(voice, 1, usual);
    const level = getLevel(play(voice, 0.5, usual));

    for (const wrong of [NaN, Infinity, -3000, undefined as never]) {
      play(voice, 0.2, { isSeated: undefined, load: wrong, speed: wrong });
    }
    play(voice, 1, usual);
    expect(getLevel(play(voice, 0.5, usual)) / level).toBeCloseTo(1, 0);
  });

  it.each(VOICES)(
    'makes the %s silent once it is stopped',
    (_, createVoice) => {
      const voice = createVoice();
      const sound = play(voice, 1, { load: 1, speed: 4000 });

      play(voice, 3, {});
      expect(getLevel(play(voice, 0.5, {}))).toBeLessThan(
        getLevel(sound) / 100,
      );
    },
  );

  it.each(VOICES)(
    'never leaves the %s with numbers too small for a fast processor',
    (_, createVoice) => {
      const voice = createVoice();
      const smallest = 2 ** -126;

      play(voice, 1, { load: 1, speed: 4000 });
      const sound = play(voice, 30, {});

      expect(
        sound.every((value) => value === 0 || Math.abs(value) >= smallest),
      ).toBe(true);
    },
  );

  it.each(ENGINES)('makes the %s louder with load', (_, figures) => {
    const voice = new EngineVoice(figures, RATE);

    play(voice, 1, { load: 0, speed: 4000 });
    const held = play(voice, 0.5, { load: 0, speed: 4000 });

    play(voice, 0.5, { load: 1, speed: 4000 });
    expect(
      getLevel(play(voice, 0.5, { load: 1, speed: 4000 })),
    ).toBeGreaterThan(2 * getLevel(held));
  });

  it.each(ENGINES)('fires the %s at its own rhythm', (_, figures) => {
    const voice = new EngineVoice(figures, RATE);
    const firing = (4000 / 120) * figures.firing.length;

    play(voice, 1, { load: 1, speed: 4000 });
    const sound = play(voice, 1, { load: 1, speed: 4000 });

    expect(getTone(sound, firing)).toBeGreaterThan(
      10 * getTone(sound, firing * 1.13),
    );
  });
});
