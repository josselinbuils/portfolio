import { type FunctionComponent } from 'preact';

import {
  cancelDraft,
  toggleSection,
  updateSection,
} from '../../../store/actions';
import { type Section, useCADStore } from '../../../store/useCADStore';
import { CheckboxField } from '../../CheckboxField';
import { Icon } from '../../Icon';
import { NumberField } from '../../NumberField';
import classes from '../FeaturePanel.module.css';
import { PlaneField } from './PlaneField';

export const SectionPanel: FunctionComponent<Section> = ({
  isFlipped,
  offset,
  plane,
}) => (
  <form
    aria-label="Section"
    className={classes.panel}
    onSubmit={(event) => {
      event.preventDefault();
      toggleSection();
    }}
  >
    <h2 className={classes.title}>
      <Icon name="section" />
      Section
    </h2>
    <PlaneField
      onChange={(value) => updateSection({ offset: 0, plane: value })}
      plane={plane}
    />
    <NumberField
      label="Distance"
      onChange={(value) => updateSection({ offset: value })}
      value={offset}
    />
    <CheckboxField
      label="Flip"
      onChange={(value) => updateSection({ isFlipped: value })}
      value={isFlipped}
    />
    <div className={classes.actions}>
      <button
        onClick={() => {
          cancelDraft();
          useCADStore.setState({ section: undefined });
        }}
        type="button"
      >
        Remove
      </button>
      <button className={classes.confirm} type="submit">
        OK
      </button>
    </div>
  </form>
);
