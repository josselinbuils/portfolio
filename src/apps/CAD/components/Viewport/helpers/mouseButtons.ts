import { MOUSE } from 'three';

import { MouseButton } from '@/platform/constants';

export type MouseAction = 'none' | 'pan' | 'turn' | 'zoom';

export type MouseButtonName =
  'ctrlMiddle' | 'left' | 'middle' | 'right' | 'shiftMiddle';

/** What dragging with each one does. */
export type MouseButtons = Record<MouseButtonName, MouseAction>;

export type MouseSettings = {
  /** The ones of the normal view when missing. */
  sketch?: MouseButtons;
  view: MouseButtons;
};

export const DEFAULT_MOUSE_SETTINGS: MouseSettings = {
  view: {
    ctrlMiddle: 'turn',
    left: 'turn',
    middle: 'pan',
    right: 'pan',
    shiftMiddle: 'turn',
  },
};

export const MOUSE_ACTIONS: { label: string; value: MouseAction }[] = [
  { label: 'Turn', value: 'turn' },
  { label: 'Pan', value: 'pan' },
  { label: 'Zoom', value: 'zoom' },
  { label: 'Nothing', value: 'none' },
];

export const MOUSE_BUTTONS: { label: string; name: MouseButtonName }[] = [
  { label: 'Left', name: 'left' },
  { label: 'Middle', name: 'middle' },
  { label: 'Shift + middle', name: 'shiftMiddle' },
  { label: 'Ctrl + middle', name: 'ctrlMiddle' },
  { label: 'Right', name: 'right' },
];

export const MOUSE_PRESETS: { buttons: MouseButtons; name: string }[] = [
  { buttons: DEFAULT_MOUSE_SETTINGS.view, name: 'Default' },
  {
    buttons: {
      ctrlMiddle: 'none',
      left: 'turn',
      middle: 'pan',
      right: 'none',
      shiftMiddle: 'turn',
    },
    name: 'Like Fusion',
  },
  {
    buttons: {
      ctrlMiddle: 'pan',
      left: 'turn',
      middle: 'turn',
      right: 'none',
      shiftMiddle: 'zoom',
    },
    name: 'Like SolidWorks',
  },
  {
    buttons: {
      ctrlMiddle: 'pan',
      left: 'turn',
      middle: 'pan',
      right: 'turn',
      shiftMiddle: 'pan',
    },
    name: 'Like Onshape',
  },
  {
    buttons: {
      ctrlMiddle: 'zoom',
      left: 'turn',
      middle: 'turn',
      right: 'none',
      shiftMiddle: 'pan',
    },
    name: 'Like Blender',
  },
];

const ORBIT_ACTIONS: Record<MouseAction, MOUSE | null> = {
  none: null,
  pan: MOUSE.PAN,
  turn: MOUSE.ROTATE,
  zoom: MOUSE.DOLLY,
};

/** The left button of a sketch draws, whatever it does in the normal view. */
export function getMouseButtons(
  { sketch, view }: MouseSettings,
  isSketching: boolean,
): MouseButtons {
  return isSketching ? { ...(sketch ?? view), left: 'none' } : view;
}

/**
 * What to ask the controls of three.js for when a button is pressed. With a key
 * they turn instead of panning and the other way round, which only the left and
 * right buttons follow.
 */
export function getOrbitAction(
  { button, ctrlKey, metaKey, shiftKey }: MouseEvent,
  { ctrlMiddle, left, middle, right, shiftMiddle }: MouseButtons,
): MOUSE | null {
  if (button !== MouseButton.Middle) {
    return ORBIT_ACTIONS[button === MouseButton.Left ? left : right];
  }
  if (!ctrlKey && !metaKey && !shiftKey) {
    return ORBIT_ACTIONS[middle];
  }
  const action = shiftKey ? shiftMiddle : ctrlMiddle;

  return { ...ORBIT_ACTIONS, pan: MOUSE.ROTATE, turn: MOUSE.PAN }[action];
}

export function getPresetName(settings: MouseSettings): string | undefined {
  return MOUSE_PRESETS.find(({ buttons: view }) =>
    [false, true].every((isSketching) => {
      const buttons = getMouseButtons(settings, isSketching);
      const presetButtons = getMouseButtons({ view }, isSketching);

      return MOUSE_BUTTONS.every(
        ({ name }) => buttons[name] === presetButtons[name],
      );
    }),
  )?.name;
}

/** Gives the defaults when what was stored is missing or damaged. */
export function parseMouseSettings(json: string | null): MouseSettings {
  try {
    const { sketch, view } = JSON.parse(json ?? '{}') as Partial<MouseSettings>;

    if (isComplete(view) && (sketch === undefined || isComplete(sketch))) {
      return { sketch, view };
    }
  } catch {
    // Not some JSON, or nothing in it
  }
  return DEFAULT_MOUSE_SETTINGS;
}

function isComplete(buttons?: MouseButtons): buttons is MouseButtons {
  return MOUSE_BUTTONS.every(({ name }) =>
    MOUSE_ACTIONS.some(({ value }) => value === buttons?.[name]),
  );
}
