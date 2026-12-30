import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import { useCADStore } from '../../../store/useCADStore';
import {
  type FeatureOf,
  type ScrewHead,
  type ThreadSize,
} from '../../../types/Feature';
import { getHeadSizes, getLengths, THREADS } from '../../../utils/fasteners';
import { formatMeasure } from '../../../utils/formatMeasure';
import { CheckboxField } from '../../CheckboxField';
import fieldClasses from '../../Field.module.css';
import { SMOOTH_THREAD_NOTE } from '../../PartSizeFields/helpers/getShapeNote';
import { SelectField } from '../../SelectField';
import classes from '../FeaturePanel.module.css';

const HEADS: [ScrewHead, string][] = [
  ['cap', 'Cap'],
  ['button', 'Button'],
  ['countersunk', 'Countersunk'],
  ['hex', 'Hex'],
];

export type ScrewFieldsProps = { feature: FeatureOf<'screw'> };

export const ScrewFields: FunctionComponent<ScrewFieldsProps> = ({
  feature,
}) => {
  const plan = useCADStore((state) => state.model?.screws);
  const thread = feature.thread ?? plan?.thread;

  /** What is proposed follows the model, unless something else is chosen. */
  const choose = <Value,>(value: Value, proposedValue: Value | undefined) =>
    value === proposedValue ? undefined : value;

  const holeField = (
    <p className={fieldClasses.field}>
      Holes
      <span>
        {plan
          ? `${plan.screws.length} of ${formatMeasure(2 * plan.screws[0].walls[0].hole.radius)}`
          : 'Click a round hole'}
      </span>
    </p>
  );
  const threadField = thread && (
    <SelectField
      label="Thread"
      onChange={(value) =>
        updateDraft({
          ...feature,
          thread: choose(value as ThreadSize, plan?.proposedThread),
        })
      }
      options={(plan?.threads ?? THREADS).map((name) => [
        name,
        name === plan?.proposedThread ? `${name}, found` : name,
      ])}
      value={thread}
    />
  );

  if (!plan || !thread) {
    return (
      <>
        {holeField}
        {threadField}
      </>
    );
  }
  const heads = HEADS.filter(([head]) => getHeadSizes(thread, head));
  const head =
    feature.head && getHeadSizes(thread, feature.head)
      ? feature.head
      : plan.proposedHead;
  const lengths = getLengths(thread, head);
  const length =
    feature.length && lengths.includes(feature.length)
      ? feature.length
      : plan.length;
  const hasPart = (kind: 'insert' | 'nut') =>
    plan.screws[0].parts.some((part) => part.kind === kind);

  return (
    <>
      {holeField}
      {plan.hasOtherHoles && (
        <CheckboxField
          label="All the same"
          onChange={(isAll) => updateDraft({ ...feature, isAll })}
          value={feature.isAll}
        />
      )}
      {threadField}
      <SelectField
        label="Head"
        onChange={(value) =>
          updateDraft({
            ...feature,
            head: choose(value as ScrewHead, plan.proposedHead),
          })
        }
        options={heads}
        value={head}
      />
      <SelectField
        label="Length"
        onChange={(value) =>
          updateDraft({
            ...feature,
            length: choose(Number(value), plan.proposedLength),
          })
        }
        options={lengths.map((value) => [
          String(value),
          value === plan.proposedLength
            ? `${formatMeasure(value)}, auto`
            : formatMeasure(value),
        ])}
        value={String(length)}
      />
      {plan.canHaveInsert && (
        <CheckboxField
          label="Heat-set insert"
          onChange={(hasInsert) => updateDraft({ ...feature, hasInsert })}
          value={feature.hasInsert ?? hasPart('insert')}
        />
      )}
      {plan.canHaveNut && (
        <CheckboxField
          label="Nut"
          onChange={(hasNut) => updateDraft({ ...feature, hasNut })}
          value={feature.hasNut ?? hasPart('nut')}
        />
      )}
      {plan.canHaveWasher && (
        <CheckboxField
          label="Washer"
          onChange={(hasWasher) => updateDraft({ ...feature, hasWasher })}
          value={feature.hasWasher}
        />
      )}
      {plan.hasOtherSide && (
        <CheckboxField
          label="Other side"
          onChange={(isFlipped) => updateDraft({ ...feature, isFlipped })}
          value={feature.isFlipped}
        />
      )}
      {plan.warning && (
        <p className={classes.error} role="alert">
          {plan.warning}
        </p>
      )}
      <p className={classes.note}>{SMOOTH_THREAD_NOTE}</p>
    </>
  );
};
