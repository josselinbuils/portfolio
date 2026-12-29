import { MOUSE } from 'three';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MOUSE_SETTINGS,
  getMouseButtons,
  getOrbitAction,
  getPresetName,
  MOUSE_PRESETS,
  type MouseSettings,
  parseMouseSettings,
} from './mouseButtons';

describe('mouseButtons', () => {
  const defaults = DEFAULT_MOUSE_SETTINGS.view;
  const blender = MOUSE_PRESETS.at(-1)!.buttons;

  /** What the controls of three.js do in the end. */
  const drag = (
    settings: MouseSettings,
    isSketching: boolean,
    button: number,
    keys: Partial<MouseEvent> = {},
  ) => {
    const action = getOrbitAction(
      { button, ...keys } as MouseEvent,
      getMouseButtons(settings, isSketching),
    );
    const isSwapped = Object.values(keys).includes(true);

    switch (action) {
      case MOUSE.DOLLY:
        return 'zoom';
      case MOUSE.PAN:
        return isSwapped ? 'turn' : 'pan';
      case MOUSE.ROTATE:
        return isSwapped ? 'pan' : 'turn';
      default:
        return 'none';
    }
  };
  const dragAll = (settings: MouseSettings, isSketching: boolean) =>
    [0, 1, 2].map((button) =>
      [{}, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }]
        .map((keys) => drag(settings, isSketching, button, keys))
        .join(' '),
    );

  it('gives each button its action, with the keys too', () => {
    expect(dragAll(DEFAULT_MOUSE_SETTINGS, false)).toEqual([
      'turn pan pan pan',
      'pan turn turn turn',
      'pan turn turn turn',
    ]);
    expect(dragAll({ view: blender }, false)).toEqual([
      'turn pan pan pan',
      'turn pan zoom zoom',
      'none none none none',
    ]);
  });

  it('leaves the left button to the drawing in a sketch', () => {
    expect(dragAll({ sketch: blender, view: defaults }, true)).toEqual([
      'none none none none',
      'turn pan zoom zoom',
      'none none none none',
    ]);
  });

  it('finds the preset that both views follow', () => {
    expect(getPresetName({ view: { ...blender } })).toBe('Like Blender');
    // The left button of a sketch does not count
    expect(
      getPresetName({ sketch: { ...blender, left: 'pan' }, view: blender }),
    ).toBe('Like Blender');
    expect(getPresetName({ sketch: defaults, view: blender })).toBeUndefined();
    expect(
      getPresetName({ view: { ...defaults, left: 'pan' } }),
    ).toBeUndefined();
  });

  it('reads back what was stored', () => {
    const settings = { sketch: defaults, view: blender };

    expect(parseMouseSettings(JSON.stringify(settings))).toEqual(settings);
    expect(parseMouseSettings(JSON.stringify({ view: blender }))).toEqual({
      view: blender,
    });
  });

  it.each([
    null,
    '',
    'null',
    '{"view":',
    '{"view":{"left":"pan"}}',
    JSON.stringify({ view: { ...blender, right: 'fly' } }),
    JSON.stringify({ sketch: null, view: blender }),
    JSON.stringify({ sketch: { left: 'pan' }, view: blender }),
  ])('gives the defaults for %s', (json) => {
    expect(parseMouseSettings(json)).toBe(DEFAULT_MOUSE_SETTINGS);
  });
});
