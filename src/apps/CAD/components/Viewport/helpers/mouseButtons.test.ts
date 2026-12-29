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
  const solidWorks = MOUSE_PRESETS.at(-1)!.buttons;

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

  it('gives each button its action, that the keys only change for the left and right ones', () => {
    expect(dragAll(DEFAULT_MOUSE_SETTINGS, false)).toEqual([
      'turn pan pan pan',
      'pan pan pan pan',
      'pan turn turn turn',
    ]);
    expect(dragAll({ view: solidWorks }, false)).toEqual([
      'turn pan pan pan',
      'turn turn turn turn',
      'pan turn turn turn',
    ]);
  });

  it('leaves the left button to the drawing in a sketch', () => {
    expect(dragAll({ sketch: solidWorks, view: defaults }, true)).toEqual([
      'none none none none',
      'turn turn turn turn',
      'pan turn turn turn',
    ]);
  });

  it('finds the preset that both views follow', () => {
    expect(getPresetName({ view: { ...solidWorks } })).toBe(
      'Like SolidWorks or Blender',
    );
    // The left button of a sketch does not count
    expect(
      getPresetName({
        sketch: { ...solidWorks, left: 'pan' },
        view: solidWorks,
      }),
    ).toBe('Like SolidWorks or Blender');
    expect(
      getPresetName({ sketch: defaults, view: solidWorks }),
    ).toBeUndefined();
    expect(
      getPresetName({ view: { ...defaults, left: 'pan' } }),
    ).toBeUndefined();
  });

  it('reads back what was stored', () => {
    const settings = { sketch: defaults, view: solidWorks };

    expect(parseMouseSettings(JSON.stringify(settings))).toEqual(settings);
    expect(parseMouseSettings(JSON.stringify({ view: solidWorks }))).toEqual({
      view: solidWorks,
    });
  });

  it.each([
    null,
    '',
    'null',
    '{"view":',
    '{"view":{"left":"pan"}}',
    JSON.stringify({ view: { ...solidWorks, right: 'fly' } }),
    JSON.stringify({ sketch: null, view: solidWorks }),
    JSON.stringify({ sketch: { left: 'pan' }, view: solidWorks }),
  ])('gives the defaults for %s', (json) => {
    expect(parseMouseSettings(json)).toBe(DEFAULT_MOUSE_SETTINGS);
  });
});
