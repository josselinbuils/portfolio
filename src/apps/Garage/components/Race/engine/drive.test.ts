import { describe, expect, it } from 'vitest';

import { ALL_RACERS } from '../racers';
import { type Controls, drive, type Motion } from './drive';

describe('drive', () => {
  const STEP = 1 / 120;
  const mazda = ALL_RACERS[1].figures;

  function run(
    controls: Partial<Controls>,
    time: number,
    { figures = mazda, isOnGrass = false, speed = 0 } = {},
  ): Motion {
    const motion = { heading: 0, speed, steer: 0, turnRate: 0, x: 0, z: 0 };

    for (let passed = 0; passed < time; passed += STEP) {
      drive(
        motion,
        { brake: 0, gas: 0, steer: 0, ...controls },
        figures,
        isOnGrass,
        STEP,
      );
    }
    return motion;
  }

  it.each(
    ALL_RACERS.flatMap(({ figures, vehicle }) => {
      const time = vehicle.mainFigures.find(([label]) => label === '0 to 100');
      return time ? [{ figures, name: vehicle.name, time: time[1] }] : [];
    }),
  )('makes the $name go from 0 to 100 km/h in $time', ({ figures, time }) => {
    const speed = run({ gas: 1 }, parseFloat(time), { figures }).speed * 3.6;

    expect(speed).toBeGreaterThan(97);
    expect(speed).toBeLessThan(103);
  });

  it('turns to the right, which is towards -x from z', () => {
    const { heading, x } = run({ steer: 1 }, 1, { speed: 15 });

    expect(heading).toBeLessThan(0);
    expect(x).toBeLessThan(0);
  });

  it('stops, then goes back', () => {
    expect(run({ brake: 1 }, 2, { speed: 15 }).speed).toBeLessThanOrEqual(0);
    expect(run({ brake: 1 }, 6, { speed: 15 }).z).toBeLessThan(13);
  });

  it('is slower on the grass', () => {
    const onGrass = run({ gas: 1 }, 5, { isOnGrass: true }).speed;

    expect(onGrass).toBeLessThan(0.8 * run({ gas: 1 }, 5).speed);
  });
});
