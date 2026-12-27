import { type FunctionComponent } from 'preact';

import { updateDraft } from '../../../store/actions';
import {
  type ExtrusionExtent,
  type Feature,
  type FeatureOf,
} from '../../../types/Feature';
import {
  type Extent,
  getExtent,
  getSideExtent,
  setDistance,
  setExtent,
  setSideExtent,
  type SideExtent,
} from '../../../utils/extrusion';
import { CheckboxField } from '../../CheckboxField';
import { NumberField } from '../../NumberField';
import { SelectField } from '../../SelectField';
import { MIN_LENGTH } from '../constants';
import { PickField } from './PickField';

const SIDE_EXTENTS = [
  ['distance', 'Distance'],
  ['end', 'To an object'],
  ['throughAll', 'Through all'],
];
const EXTENTS = [
  ...SIDE_EXTENTS,
  ['symmetric', 'Symmetric'],
  ['twoSides', 'Two sides'],
];

export type ExtentFieldsProps = {
  extrusion: FeatureOf<'extrude'>;
  features: Feature[];
  isFocused: boolean;
};

/** How far an extrusion goes. */
export const ExtentFields: FunctionComponent<ExtentFieldsProps> = ({
  extrusion,
  features,
  isFocused,
}) => {
  const { distance, isSymmetric = false, operation, otherSide } = extrusion;
  const extent = getExtent(extrusion);

  /** Something without an end can only be removed. */
  const getOptions = (options: string[][], current: ExtrusionExtent) =>
    options.filter(
      ([value]) =>
        value !== 'throughAll' ||
        current.throughAll ||
        ['cut', 'intersect'].includes(operation),
    );
  const changeSide = (side: ExtrusionExtent) =>
    updateDraft({ ...extrusion, ...side });
  const changeOtherSide = (side: ExtrusionExtent) =>
    updateDraft({ ...extrusion, otherSide: side });

  return (
    <>
      <SelectField
        label="Extent"
        onChange={(value) =>
          updateDraft(setExtent(extrusion, value as Extent, features))
        }
        options={getOptions(EXTENTS, extrusion)}
        value={extent}
      />
      {otherSide && (
        <SelectField
          label="First side"
          onChange={(value) =>
            changeSide(setSideExtent(extrusion, value as SideExtent))
          }
          options={getOptions(SIDE_EXTENTS, extrusion)}
          value={getSideExtent(extrusion)}
        />
      )}
      <SideFields
        extent={extrusion}
        isFocused={isFocused}
        min={isSymmetric ? MIN_LENGTH : undefined}
        onChange={changeSide}
        onDistanceChange={(value) =>
          updateDraft(setDistance(extrusion, value, features))
        }
      />
      {extent === 'throughAll' && (
        <CheckboxField
          label="Both sides"
          onChange={(value) =>
            updateDraft({ ...extrusion, isSymmetric: value || undefined })
          }
          value={isSymmetric}
        />
      )}
      {extent === 'throughAll' && !isSymmetric && (
        <CheckboxField
          label="Flip"
          onChange={(value) =>
            updateDraft({
              ...extrusion,
              distance: (Math.abs(distance) || 1) * (value ? -1 : 1),
            })
          }
          value={distance < 0}
        />
      )}
      {otherSide && (
        <>
          <SelectField
            label="Second side"
            onChange={(value) =>
              changeOtherSide(setSideExtent(otherSide, value as SideExtent))
            }
            options={getOptions(SIDE_EXTENTS, otherSide)}
            value={getSideExtent(otherSide)}
          />
          <SideFields
            extent={otherSide}
            onChange={changeOtherSide}
            onDistanceChange={(value) =>
              changeOtherSide({ ...otherSide, distance: value })
            }
          />
        </>
      )}
    </>
  );
};

type SideFieldsProps = {
  extent: ExtrusionExtent;
  isFocused?: boolean;
  min?: number;
  onChange: (extent: ExtrusionExtent) => void;
  onDistanceChange: (distance: number) => void;
};

const SideFields: FunctionComponent<SideFieldsProps> = ({
  extent,
  isFocused,
  min,
  onChange,
  onDistanceChange,
}) => {
  const { distance, end, throughAll } = extent;

  if (end) {
    const { offset, ref } = end;

    return (
      <>
        <PickField
          label="Up to"
          onReset={() => onChange({ ...extent, end: { offset: 0 } })}
          picked={ref}
        />
        {ref && (ref.kind === 'corner' || ref.normal) && (
          <NumberField
            label="Offset"
            onChange={(value) =>
              onChange({ ...extent, end: { offset: value, ref } })
            }
            value={offset}
          />
        )}
      </>
    );
  }
  return throughAll ? null : (
    <NumberField
      isFocused={isFocused}
      label="Distance"
      min={min}
      onChange={onDistanceChange}
      value={distance}
    />
  );
};
