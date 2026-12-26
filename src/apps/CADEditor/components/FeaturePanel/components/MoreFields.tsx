import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { updateDraft } from '../../../store/actions';
import {
  type ExtrusionStart,
  type Feature,
  type FeatureOf,
} from '../../../types/Feature';
import { toggleTarget } from '../../../utils/features';
import { getClosedShapes } from '../../../utils/sketchProfile';
import { CheckboxField } from '../../CheckboxField';
import { NumberField } from '../../NumberField';
import { SelectField } from '../../SelectField';
import classes from '../FeaturePanel.module.css';
import { PickField } from './PickField';

const STARTS = [
  ['profile', 'Profile'],
  ['face', 'Another face'],
];

export type MoreFieldsProps = {
  /** Identifier and name of the ones that can be changed. */
  bodies: string[][];
  feature: FeatureOf<'extrude' | 'revolve'>;
  /** The ones that come before. */
  features: Feature[];
};

/** What most of the extrusions and of the revolutions do not need. */
export const MoreFields: FunctionComponent<MoreFieldsProps> = ({
  bodies,
  feature,
  features,
}) => {
  const {
    operation,
    otherProfiles = [],
    otherTargetIds = [],
    sketchId,
    targetId,
    type,
  } = feature;
  const start: ExtrusionStart = (feature.type === 'extrude' &&
    feature.start) || { from: 'profile', offset: 0 };
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const isUsed =
    otherProfiles.length > 0 ||
    otherTargetIds.length > 0 ||
    start.from === 'face' ||
    start.offset !== 0;

  // Stays as the user leaves it once nothing is used any more
  useEffect(() => {
    if (isUsed && detailsRef.current) {
      detailsRef.current.open = true;
    }
  }, [isUsed]);

  const otherBodies = bodies.filter(([id]) => id !== '' && id !== targetId);
  const otherSketches = features
    .filter((item) => item.type === 'sketch')
    .filter((item) => item.id !== sketchId && getClosedShapes(item).length > 0);
  const hasBodies = operation !== 'new' && otherBodies.length > 0;

  if (type === 'revolve' && !hasBodies && otherSketches.length === 0) {
    return null;
  }

  function changeStart(change: Partial<ExtrusionStart>): void {
    const { face, from, offset } = { ...start, ...change };

    updateDraft({
      ...feature,
      start:
        from === 'profile' && offset === 0
          ? undefined
          : { ...(from === 'face' && { face }), from, offset },
    } as Feature);
  }

  return (
    <details className={classes.more} ref={detailsRef}>
      <summary>More options</summary>
      {type === 'extrude' && (
        <>
          <SelectField
            label="Start from"
            onChange={(from) =>
              changeStart({ from: from as ExtrusionStart['from'] })
            }
            options={STARTS}
            value={start.from}
          />
          {start.from === 'face' && (
            <PickField
              label="Start face"
              onReset={() => changeStart({ face: undefined })}
              picked={start.face}
            />
          )}
          <NumberField
            label="Start offset"
            onChange={(offset) => changeStart({ offset })}
            value={start.offset}
          />
        </>
      )}
      {otherSketches.length > 0 && (
        <p className={classes.note}>Also {type} (or Ctrl+click them):</p>
      )}
      {otherSketches.map(({ id, name }) => (
        <CheckboxField
          key={id}
          label={name}
          onChange={(value) =>
            updateDraft({
              ...feature,
              otherProfiles: value
                ? [...otherProfiles, { sketchId: id }]
                : otherProfiles.filter((other) => other.sketchId !== id),
            })
          }
          value={otherProfiles.some((other) => other.sketchId === id)}
        />
      ))}
      {hasBodies && (
        <p className={classes.note}>Also {operation} (or Ctrl+click them):</p>
      )}
      {hasBodies &&
        otherBodies.map(([id, name]) => (
          <CheckboxField
            key={id}
            label={name}
            onChange={() => updateDraft(toggleTarget(feature, id))}
            value={otherTargetIds.includes(id)}
          />
        ))}
    </details>
  );
};
