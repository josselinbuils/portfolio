import { describe, expect, it } from 'vitest';

import { getVrControls } from './getVrControls';

describe('getVrControls', () => {
  const createSource = (
    handedness: XRHandedness,
    trigger: number,
    stick: number,
    isPressed = false,
  ) => ({
    gamepad: {
      axes: [0, 0, stick, 0],
      buttons: [trigger, 0, 0, 0, Number(isPressed)].map((value) => ({
        pressed: value > 0.5,
        value,
      })),
    } as unknown as Gamepad,
    handedness,
  });

  it('goes with the right trigger, and brakes with the left one', () => {
    expect(
      getVrControls([
        createSource('left', 0.3, 0),
        createSource('right', 0.8, 0),
      ]),
    ).toEqual({ brake: 0.3, gas: 0.8, isAgainPressed: false, steer: 0 });
  });

  it('turns with the stick that is pushed the most', () => {
    expect(
      getVrControls([
        createSource('left', 0, -1),
        createSource('right', 0, 0.3),
      ]).steer,
    ).toBe(-1);
  });

  it('does not turn with a stick that is left alone', () => {
    expect(getVrControls([createSource('right', 0, 0.08)]).steer).toBeCloseTo(
      0,
    );
  });

  it('takes the top button of any hand', () => {
    expect(
      getVrControls([
        createSource('left', 0, 0, true),
        createSource('right', 0, 0),
      ]).isAgainPressed,
    ).toBe(true);
  });

  it('accepts bare hands', () => {
    expect(getVrControls([{ handedness: 'right' }])).toEqual({
      brake: 0,
      gas: 0,
      isAgainPressed: false,
      steer: 0,
    });
  });
});
