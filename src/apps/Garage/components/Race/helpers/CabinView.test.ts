import { Group, Mesh, Scene, Texture, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { VEHICLES } from '../../../vehicles';
import { Game } from '../engine/Game';
import { ALL_RACERS } from '../racers';
import { CabinView } from './CabinView';
import { drawSpeed } from './drawSpeed';
import { loadCabin } from './loadCabin';

vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PMREMGenerator: class {
    dispose = vi.fn<() => void>();
    fromScene = () => ({ texture: new Texture() });
  },
}));
vi.mock('./drawSpeed');
vi.mock('./loadCabin');

describe('CabinView', () => {
  it('should show the power of the motor, whoever moves the camera', async () => {
    const [racer] = ALL_RACERS;
    const { player } = new Game([racer.figures], 0);
    const display = Object.assign(new Group(), { name: 'display' });
    const wheel = Object.assign(new Group(), { name: 'steering_wheel' });

    vi.stubGlobal('document', { createElement: () => ({}) });
    vi.mocked(loadCabin).mockResolvedValue(
      new Group().add(display.add(new Mesh()), wheel),
    );
    const view = await CabinView.load(
      VEHICLES[0].cabin!,
      racer,
      {
        compileAsync: vi.fn<() => void>(),
        setRenderTarget: vi.fn<() => void>(),
      } as unknown as WebGLRenderer,
      new Scene(),
    );
    player.motion.speed = 20;
    view.update(player, [], new Group(), 1);

    expect(vi.mocked(drawSpeed).mock.lastCall?.[1]).toEqual({
      power: 1,
      speed: 72,
    });
  });
});
