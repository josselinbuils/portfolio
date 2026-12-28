import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import { type FeatureOf } from '../../../types/Feature';
import { formatMeasure } from '../../../utils/formatMeasure';
import { getThreadCylinder } from '../../../utils/threads';
import { CheckboxField } from '../../CheckboxField';
import { NumberField } from '../../NumberField';
import { SelectField } from '../../SelectField';
import { MIN_LENGTH } from '../constants';
import classes from '../FeaturePanel.module.css';
import { PickField } from './PickField';

const LENGTHS = [
  ['whole', 'Whole'],
  ['distance', 'Distance'],
];
const PITCH_MIN = 0.2;

export type ThreadFieldsProps = { feature: FeatureOf<'thread'> };

export const ThreadFields: FunctionComponent<ThreadFieldsProps> = ({
  feature,
}) => {
  const bodies = useCADStore((state) => state.model?.pickableBodies);
  const { isFlipped, isLeftHanded, isWhole, length, on, pitch, play } = feature;
  const cylinder = getThreadCylinder(
    feature,
    bodies?.find(({ id }) => id === on?.bodyId),
  );

  return (
    <>
      <PickField
        label="On"
        onReset={() => updateDraft({ ...feature, on: undefined })}
        picked={on}
      />
      {on && (
        <>
          <NumberField
            label="Pitch"
            min={PITCH_MIN}
            onChange={(value) => updateDraft({ ...feature, pitch: value })}
            value={pitch}
          />
          {cylinder?.isInside && (
            <NumberField
              label="Play"
              max={2}
              min={0}
              onChange={(value) => updateDraft({ ...feature, play: value })}
              value={play}
            />
          )}
          <SelectField
            label="Length"
            onChange={(value) =>
              updateDraft({ ...feature, isWhole: value === 'whole' })
            }
            options={LENGTHS}
            value={isWhole ? 'whole' : 'distance'}
          />
          {!isWhole && (
            <NumberField
              label="Distance"
              max={cylinder?.length}
              min={MIN_LENGTH}
              onChange={(value) => updateDraft({ ...feature, length: value })}
              value={length}
            />
          )}
          <CheckboxField
            label="Other end"
            onChange={(value) => updateDraft({ ...feature, isFlipped: value })}
            value={isFlipped}
          />
          <CheckboxField
            label="Left-handed"
            onChange={(value) =>
              updateDraft({ ...feature, isLeftHanded: value })
            }
            value={isLeftHanded}
          />
          {cylinder && (
            <p className={classes.note}>
              {`Goes ${cylinder.isInside ? 'on a cylinder' : 'in a hole'} of ${formatMeasure(2 * cylinder.radius)} with the same thread.${cylinder.isInside ? '' : ' The play is added to the hole.'}`}
            </p>
          )}
        </>
      )}
    </>
  );
};
