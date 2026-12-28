import { type FunctionComponent } from 'preact';

import { deleteSelected, updateDraft } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import {
  type FeatureOf,
  type HoleKind,
  type ScrewSize,
} from '../../../types/Feature';
import { formatMeasure } from '../../../utils/formatMeasure';
import { changeHoles, getHoleSizes, SCREWS } from '../../../utils/screws';
import fieldClasses from '../../Field.module.css';
import { NumberField } from '../../NumberField';
import { SelectField } from '../../SelectField';
import { MIN_LENGTH } from '../constants';
import classes from '../FeaturePanel.module.css';

const DEPTHS = [
  ['throughAll', 'Through all'],
  ['distance', 'Distance'],
];
const KINDS: [HoleKind, string][] = [
  ['plain', 'Plain'],
  ['countersunk', 'Countersunk'],
  ['counterbore', 'Cylindrical head'],
  ['nut', 'Nut pocket'],
  ['insert', 'Heat-set insert'],
];

export type HoleFieldsProps = { feature: FeatureOf<'hole'> };

/** Settings of all the holes of a step. */
export const HoleFields: FunctionComponent<HoleFieldsProps> = ({ feature }) => {
  const selectedHoleIndex = useCADStore((state) => state.selectedHoleIndex);
  const { depth, holes, kind, play, screw, throughAll } = feature;

  return (
    <>
      <p className={fieldClasses.field}>
        Holes
        <span>
          {holes.length > 0 ? `${holes.length} placed` : 'Click a flat face'}
        </span>
      </p>
      <SelectField
        label="Screw"
        onChange={(value) =>
          updateDraft(changeHoles(feature, { screw: value as ScrewSize }))
        }
        options={Object.keys(SCREWS).map((name) => [name, name])}
        value={screw}
      />
      <SelectField
        label="Kind"
        onChange={(value) =>
          updateDraft(changeHoles(feature, { kind: value as HoleKind }))
        }
        options={KINDS}
        value={kind}
      />
      {kind !== 'insert' && (
        <NumberField
          label="Play"
          max={2}
          min={0}
          onChange={(value) => updateDraft({ ...feature, play: value })}
          value={play}
        />
      )}
      <SelectField
        label="Depth"
        onChange={(value) =>
          updateDraft({ ...feature, throughAll: value === 'throughAll' })
        }
        options={DEPTHS}
        value={throughAll ? 'throughAll' : 'distance'}
      />
      {!throughAll && (
        <NumberField
          label="Distance"
          min={MIN_LENGTH}
          onChange={(value) => updateDraft({ ...feature, depth: value })}
          value={depth}
        />
      )}
      <p className={classes.note}>{describe(feature)}</p>
      {selectedHoleIndex !== undefined && holes.length > selectedHoleIndex && (
        <button
          className={classes.choice}
          onClick={deleteSelected}
          title="Remove the selected hole (Del)"
          type="button"
        >
          Remove this hole
        </button>
      )}
    </>
  );
};

function describe(feature: FeatureOf<'hole'>): string {
  const { diameter, head } = getHoleSizes(feature);
  const hole = `Hole of ${formatMeasure(diameter)}`;
  const width = head && formatMeasure(head.width);

  switch (feature.kind) {
    case 'counterbore':
    case 'countersunk':
      return `${hole}, ${width} for the head.`;
    case 'insert':
      return `${hole}, for an insert of ${formatMeasure(SCREWS[feature.screw].insert.length)}.`;
    case 'nut':
      return `${hole}. The nut, ${width} wide, goes in the face you click.`;
    case 'plain':
      return `${hole}.`;
  }
}
