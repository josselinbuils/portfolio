import { faEyeDropper } from '@fortawesome/free-solid-svg-icons/faEyeDropper';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { COLORS, MATERIALS } from '../../../constants';
import {
  cancelDraft,
  setBodyLook,
  togglePainting,
  togglePickingColor,
} from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type MaterialId } from '../../../types/Feature';
import {
  getBodyLook,
  getBodyName,
  getChosenLook,
  withMaterial,
} from '../../../utils/features';
import { ColorField } from '../../ColorField';
import { SelectField } from '../../SelectField';
import classes from '../FeaturePanel.module.css';
import { PanelTitle } from './PanelTitle';

export type LookPanelProps = { bodyId: string };

/** Color and material of a body. */
export const LookPanel: FunctionComponent<LookPanelProps> = ({ bodyId }) => {
  const features = useCADStore(({ history }) => history.present);
  const bodies = useCADStore(({ model }) => model?.bodies) ?? [];
  const isPickingColor = useCADStore((state) => state.isPickingColor);
  const formRef = useRef<HTMLFormElement>(null);
  const index = bodies.findIndex(({ id }) => id === bodyId);

  // The keyboard goes on from the button that opened it
  useEffect(() => formRef.current?.focus(), []);

  // Undoing can remove the body
  if (index < 0) {
    return null;
  }
  const chosenLook = getChosenLook(features, bodyId);
  const { color, material } = getBodyLook(features, bodyId, index);

  return (
    <form
      aria-label="Appearance"
      className={cn(classes.panel, classes.withLists)}
      onSubmit={(event) => {
        event.preventDefault();
        cancelDraft();
      }}
      ref={formRef}
      tabIndex={-1}
    >
      <PanelTitle icon="appearance">Appearance</PanelTitle>
      <SelectField
        label="Body"
        onChange={(id) => togglePainting(id)}
        options={bodies.map(({ id }) => [id, getBodyName(features, id)])}
        value={bodyId}
      />
      <SelectField
        label="Material"
        onChange={(value) =>
          setBodyLook(bodyId, withMaterial(chosenLook, value as MaterialId))
        }
        options={Object.entries(MATERIALS).map(([id, { label }]) => [
          id,
          label,
        ])}
        value={material}
      />
      <ColorField
        // Another body starts another change
        key={bodyId}
        label="Color"
        onChange={(value, isMoving) =>
          setBodyLook(bodyId, { ...chosenLook, color: value }, isMoving)
        }
        value={color}
      >
        {bodies.length > 1 && (
          <button
            aria-label="Take the color of another body"
            aria-pressed={isPickingColor}
            className={classes.dropper}
            onClick={togglePickingColor}
            title="Take the color of another body"
            type="button"
          >
            <FontAwesomeIcon icon={faEyeDropper} />
          </button>
        )}
      </ColorField>
      <div aria-label="Colors" className={classes.swatches} role="group">
        {COLORS.map((item) => (
          <button
            aria-label={item.label}
            aria-pressed={item.color === color}
            className={classes.swatch}
            key={item.color}
            onClick={() =>
              setBodyLook(bodyId, { ...chosenLook, color: item.color })
            }
            style={{ background: item.color }}
            title={item.label}
            type="button"
          />
        ))}
      </div>
      <div className={classes.actions}>
        <button
          disabled={!chosenLook.color && !chosenLook.material}
          onClick={() => setBodyLook(bodyId, {})}
          title="Go back to the default color and material"
          type="button"
        >
          Reset
        </button>
        <button className={classes.confirm} type="submit">
          OK
        </button>
      </div>
    </form>
  );
};
