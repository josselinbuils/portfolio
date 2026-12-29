import { faComputerMouse } from '@fortawesome/free-solid-svg-icons/faComputerMouse';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Select } from '@/platform/components/Select/Select';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { CheckboxField } from '../../CheckboxField';
import fieldClasses from '../../Field.module.css';
import { PopoverMenu } from '../../PopoverMenu/PopoverMenu';
import {
  DEFAULT_MOUSE_SETTINGS,
  getMouseButtons,
  getPresetName,
  MOUSE_ACTIONS,
  MOUSE_BUTTONS,
  MOUSE_PRESETS,
  type MouseAction,
  type MouseSettings,
  parseMouseSettings,
} from '../helpers/mouseButtons';
import { type Scene3D } from '../helpers/Scene3D';
import classes from './MouseMenu.module.css';

const PRESET_OPTIONS = MOUSE_PRESETS.map(({ name }) => ({
  label: name,
  value: name,
}));

/** Chooses what each mouse button does, for all the projects of this browser. */
export const MouseMenu: FunctionComponent<{ scene: Scene3D }> = ({ scene }) => {
  const [json, setJson] = useStoredState('cad-editor-mouse-buttons');
  const settings = useMemo(() => parseMouseSettings(json), [json]);
  const { sketch, view } = settings;
  const sketchButtons = getMouseButtons(settings, true);

  useEffect(() => scene.setMouseSettings(settings), [scene, settings]);

  function change(newSettings: MouseSettings): void {
    setJson(JSON.stringify(newSettings));
  }

  return (
    <PopoverMenu
      button={<FontAwesomeIcon icon={faComputerMouse} />}
      buttonClassName={classes.button}
      className={classes.menu}
      title="Mouse buttons"
    >
      <h2 className={classes.title}>Mouse buttons</h2>
      <div className={cn(fieldClasses.field, classes.row)}>
        <Select
          acceptsOthers
          className={classes.presets}
          label="All the buttons"
          onChange={(value) =>
            change({
              view: MOUSE_PRESETS.find(({ name }) => name === value)!.buttons,
            })
          }
          options={PRESET_OPTIONS}
          value={getPresetName(settings) ?? 'My own buttons'}
        />
      </div>
      <div className={cn(fieldClasses.field, classes.row)}>
        Drag with
        <div>Normal view</div>
        <div>Sketch</div>
      </div>
      {MOUSE_BUTTONS.map(({ label, name }) => (
        <div className={cn(fieldClasses.field, classes.row)} key={name}>
          {label}
          <Select
            label={`${label}, normal view`}
            onChange={(action) =>
              change({
                ...settings,
                view: { ...view, [name]: action as MouseAction },
              })
            }
            options={MOUSE_ACTIONS}
            value={view[name]}
          />
          <Select
            disabled={!sketch || name === 'left'}
            label={`${label}, sketch`}
            onChange={(action) =>
              change({
                ...settings,
                sketch: { ...sketchButtons, [name]: action as MouseAction },
              })
            }
            options={
              name === 'left'
                ? [{ label: 'Draw', value: sketchButtons.left }]
                : MOUSE_ACTIONS
            }
            value={sketchButtons[name]}
          />
        </div>
      ))}
      <CheckboxField
        label="Same buttons in a sketch"
        onChange={(isSame) =>
          change({ sketch: isSame ? undefined : view, view })
        }
        value={!sketch}
      />
      <div className={classes.footer}>
        <output>{getWarning(settings)}</output>
        <button onClick={() => change(DEFAULT_MOUSE_SETTINGS)} type="button">
          Back to default
        </button>
      </div>
    </PopoverMenu>
  );
};

function getWarning(settings: MouseSettings): string | undefined {
  const [isLostInView, isLostInSketch] = [false, true].map(
    (isSketching) =>
      !Object.values(getMouseButtons(settings, isSketching)).includes('pan'),
  );
  if (isLostInView && isLostInSketch) {
    return 'No button pans';
  }
  if (isLostInView) {
    return 'No button pans in the normal view';
  }
  if (isLostInSketch) {
    return 'No button pans in a sketch';
  }
}
