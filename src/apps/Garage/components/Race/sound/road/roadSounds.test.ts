import { describe, expect, it } from 'vitest';

import { getShockSounds } from './getShockSounds';
import { getStartSound } from './getStartSound';
import {
  createRoadSounds,
  type Listener,
  type Ride,
  setRoadSounds,
} from './roadSounds';
import { LOOP_NAMES } from './sounds';

describe('the sounds of the road', () => {
  const LISTENERS: Listener[] = ['cabin', 'helmet', 'outside'];

  function hear(ride: Partial<Ride>, listener: Listener = 'outside') {
    const sounds = createRoadSounds();
    const still = {
      brake: 0,
      isBike: false,
      isOnGrass: false,
      isScraping: false,
      load: 0,
      speed: 0,
    };
    setRoadSounds(sounds, { ...still, ...ride }, listener);
    return sounds;
  }

  it.each(LISTENERS)('are silent for a stopped vehicle (%s)', (listener) => {
    const sounds = hear({ brake: 1, isScraping: true, load: 1 }, listener);

    expect(LOOP_NAMES.map((name) => sounds[name].gain)).toEqual(
      LOOP_NAMES.map(() => 0),
    );
  });

  it.each(LISTENERS)('stay within what can be played (%s)', (listener) => {
    for (let speed = -4; speed <= 100; speed += 0.5) {
      for (const load of [0, 0.5, 0.9, 1]) {
        for (const isOnGrass of [false, true]) {
          const sounds = hear(
            { brake: load, isOnGrass, isScraping: true, load, speed },
            listener,
          );
          for (const name of LOOP_NAMES) {
            const { cutoff, gain, rate } = sounds[name];

            expect(gain).toBeGreaterThanOrEqual(0);
            expect(gain).toBeLessThan(12);
            expect(rate).toBeGreaterThanOrEqual(0.5);
            expect(rate).toBeLessThanOrEqual(2);
            expect(cutoff).toBeGreaterThan(50);
            expect(cutoff).toBeLessThanOrEqual(20_000);
          }
        }
      }
    }
  });

  it('are silent rather than wrong', () => {
    const wrong = { brake: NaN, load: NaN, speed: NaN };
    const gains = [wrong, { ...wrong, speed: 30 }].flatMap((ride) =>
      LOOP_NAMES.map((name) => hear(ride)[name].gain),
    );

    expect(gains.every(Number.isFinite)).toBe(true);
    expect(Math.max(...gains.slice(0, LOOP_NAMES.length))).toBe(0);
  });

  it('squeal only close to the limit of the tyres, and on the road', () => {
    const [easy, turning, braking, onGrass] = [
      { load: 0.8 },
      { load: 1 },
      { brake: 1 },
      { isOnGrass: true, load: 1 },
    ].map((ride) => hear({ ...ride, speed: 20 }).squeal.gain);

    expect(easy).toBe(0);
    expect(braking).toBeGreaterThan(0);
    expect(turning).toBeGreaterThan(braking);
    expect(onGrass).toBe(0);
    expect(hear({ brake: 1, speed: -4 }).squeal.gain).toBe(0);
  });

  it('are louder and brighter for a harder shock', () => {
    const [soft, hard] = [1, 8].map(
      (speed) => getShockSounds({ speed, with: 'barrier' }, 'outside', 0)[0],
    );
    expect(hard.gain).toBeGreaterThan(4 * soft.gain);
    expect(hard.cutoff).toBeGreaterThan(soft.cutoff);
  });

  it('count three, then go', () => {
    const names = [];
    let lastTime = -Infinity;

    for (let time = -3; time < 2; time += 1 / 60) {
      const sound = getStartSound(lastTime, time);
      lastTime = time;

      if (sound) {
        names.push(sound.name);
      }
    }
    expect(names).toEqual(['ready', 'ready', 'ready', 'go']);
  });
});
