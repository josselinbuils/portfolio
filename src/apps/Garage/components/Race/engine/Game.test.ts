import { describe, expect, it } from 'vitest';

import { ALL_RACERS } from '../racers';
import { BARRIER_OFFSET, CIRCUIT } from './circuit';
import { Game, LAP_COUNT } from './Game';

describe('Game', () => {
  const allFigures = ALL_RACERS.map(({ figures }) => figures);
  const noControls = { brake: 0, gas: 0, steer: 0 };

  it('starts after a countdown', () => {
    const game = new Game(allFigures, 1);
    const { distance } = game.player;

    game.play(2.9, { ...noControls, gas: 1 });
    expect(game.player.distance).toBe(distance);

    game.play(1, { ...noControls, gas: 1 });
    expect(game.player.distance).toBeGreaterThan(distance);
  });

  it.each([0, 1, 2, 3])(
    'lets the others arrive about when the vehicle %i should',
    (playerIndex) => {
      const game = new Game(allFigures, playerIndex);
      const { player } = game;
      const expectedTime = (LAP_COUNT * player.plan.duration) / player.pace;

      // Out of the way
      player.offset = 2 * BARRIER_OFFSET;
      Object.assign(player.motion, CIRCUIT.getPlace(player));
      game.play(expectedTime + 20, noControls);

      for (const { finishTime } of game.ranking.slice(0, 3)) {
        expect(Math.abs(finishTime! - expectedTime)).toBeLessThan(8);
      }
      expect(game.ranking.at(-1)).toBe(player);
    },
  );

  it('keeps the vehicle between the barriers', () => {
    const game = new Game(allFigures, 2);

    for (let time = 0; time < 30; time += 0.5) {
      game.play(0.5, { brake: 0, gas: 1, steer: time % 7 < 3 ? 1 : -0.3 });
      expect(Math.abs(game.player.offset)).toBeLessThan(BARRIER_OFFSET);
    }
  });
});
