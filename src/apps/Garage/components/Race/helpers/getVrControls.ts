import { type Controls } from '../engine/drive';

export type VrControls = Controls & { isAgainPressed: boolean };

/** Of a stick that is left alone. */
const DEAD_ZONE = 0.1;
/** As the browsers number them. */
const STICK_X = 2;
const TRIGGER = 0;
const TOP_BUTTON = 4;

/** What the controllers of a headset ask: the triggers are the pedals, and any stick turns. */
export function getVrControls(
  sources: Iterable<Pick<XRInputSource, 'gamepad' | 'handedness'>>,
): VrControls {
  const controls = { brake: 0, gas: 0, isAgainPressed: false, steer: 0 };

  for (const { gamepad, handedness } of sources) {
    const push = gamepad?.buttons[TRIGGER]?.value ?? 0;
    const stick = gamepad?.axes[STICK_X] ?? 0;
    const turn =
      (Math.sign(stick) * Math.max(Math.abs(stick) - DEAD_ZONE, 0)) /
      (1 - DEAD_ZONE);

    controls[handedness === 'left' ? 'brake' : 'gas'] = push;
    controls.isAgainPressed ||= gamepad?.buttons[TOP_BUTTON]?.pressed ?? false;

    if (Math.abs(turn) > Math.abs(controls.steer)) {
      controls.steer = turn;
    }
  }
  return controls;
}
