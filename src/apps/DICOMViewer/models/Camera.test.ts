import { describe, expect, it, vi } from 'vitest';

import { Camera } from './Camera';

function createCamera(): Camera {
  return new Camera({
    baseFieldOfView: 100,
    eyePoint: [0, 0, -1],
    fieldOfView: 120,
    lookPoint: [0, 0, 0],
    upVector: [0, -1, 0],
  });
}

describe('Camera', () => {
  it('is dirty once created', () => {
    expect(createCamera().isDirty()).toBe(true);
  });

  it('notifies and becomes dirty when a property changes', () => {
    const camera = createCamera();
    const listener = vi.fn<(key: string) => void>();
    camera.onUpdate.subscribe(listener);
    camera.makeClean();

    camera.fieldOfView = 60;

    expect(listener).toHaveBeenCalledWith('fieldOfView');
    expect(camera.isDirty()).toBe(true);
  });

  it('caches its basis until a property changes', () => {
    const camera = createCamera();
    camera.makeClean();
    const basis = camera.getWorldBasis();

    expect(camera.getWorldBasis()).toBe(basis);
    expect(camera.isDirty()).toBe(false);

    camera.upVector = [0, 0, 1];

    expect(camera.getWorldBasis()).not.toBe(basis);
  });
});
