import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { MATERIALS } from '../../../constants';
import {
  cancelDraft,
  setBodyLook,
  togglePainting,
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
import { Icon } from '../../Icon';
import { SelectField } from '../../SelectField';
import classes from '../FeaturePanel.module.css';

export type LookPanelProps = { bodyId: string };

/** Color and material of a body. */
export const LookPanel: FunctionComponent<LookPanelProps> = ({ bodyId }) => {
  const features = useCADStore(({ history }) => history.present);
  const bodies = useCADStore(({ model }) => model?.bodies) ?? [];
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
      className={classes.panel}
      onSubmit={(event) => {
        event.preventDefault();
        cancelDraft();
      }}
      ref={formRef}
      tabIndex={-1}
    >
      <h2 className={classes.title}>
        <Icon name="appearance" />
        Appearance
      </h2>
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
      />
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
