import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import {
  cancelDraft,
  confirmDraft,
  startSketch,
  updateDraft,
} from '../../store/actions';
import { isRepeatable } from '../../store/createFeature';
import { useCADStore } from '../../store/useCADStore';
import { type Feature, type FeatureType } from '../../types/Feature';
import { isOnFace, setDistance } from '../../utils/extrusion';
import { getBodyName } from '../../utils/features';
import { CheckboxField } from '../CheckboxField';
import fieldClasses from '../Field.module.css';
import { Icon } from '../Icon';
import { NumberField } from '../NumberField';
import { SelectField } from '../SelectField';
import { MeasurePanel } from './components/MeasurePanel';
import { PlaneField } from './components/PlaneField';
import { SectionPanel } from './components/SectionPanel';
import { BASE_PLANES, MIN_LENGTH } from './constants';
import classes from './FeaturePanel.module.css';

export type FeaturePanelProps = { active: boolean };

type NumberConfig = {
  key: string;
  label: string;
  max?: number;
  min?: number;
  unit?: string;
};

const DIAMETER = { key: 'diameter', label: 'Diameter', min: MIN_LENGTH };
const HEIGHT = { key: 'height', label: 'Height', min: MIN_LENGTH };
const POSITION = [
  { key: 'x', label: 'X' },
  { key: 'y', label: 'Y' },
  { key: 'z', label: 'Z' },
];

const NUMBERS: Record<FeatureType, NumberConfig[]> = {
  assemble: [
    { key: 'distance', label: 'Distance' },
    { key: 'angle', label: 'Angle', unit: '°' },
  ],
  box: [
    { key: 'width', label: 'Width', min: MIN_LENGTH },
    { key: 'depth', label: 'Depth', min: MIN_LENGTH },
    HEIGHT,
    ...POSITION,
  ],
  chamfer: [{ key: 'size', label: 'Distance', min: MIN_LENGTH }],
  combine: [],
  cylinder: [DIAMETER, HEIGHT, ...POSITION],
  extrude: [{ key: 'distance', label: 'Distance' }],
  fillet: [{ key: 'size', label: 'Radius', min: MIN_LENGTH }],
  import: [],
  mirror: [],
  move: [
    ...POSITION,
    { key: 'rotationX', label: 'Rotation X', unit: '°' },
    { key: 'rotationY', label: 'Rotation Y', unit: '°' },
    { key: 'rotationZ', label: 'Rotation Z', unit: '°' },
  ],
  pattern: [
    { key: 'count', label: 'Quantity', max: 100, min: 2, unit: '' },
    { key: 'spacing', label: 'Spacing' },
    { key: 'angle', label: 'Angle', max: 360, min: 1, unit: '°' },
  ],
  revolve: [{ key: 'angle', label: 'Angle', max: 360, min: 1, unit: '°' }],
  sketch: [],
  sphere: [DIAMETER, ...POSITION],
};

const LAYOUTS = [
  ['circle', 'Around an axis'],
  ['row', 'In a row'],
];

const OPERATIONS = [
  ['join', 'Join'],
  ['cut', 'Cut'],
  ['intersect', 'Intersect'],
];

/** Settings of the feature being created or edited. */
export const FeaturePanel: FunctionComponent<FeaturePanelProps> = ({
  active,
}) => {
  const {
    draft,
    history,
    isPickingPlane,
    isSectionOpen,
    measurement,
    model,
    section,
  } = useCADStore();
  const feature = draft?.present;
  const featureId = feature?.id;
  const formRef = useRef<HTMLFormElement>(null);

  // Enter then confirms the feature instead of pressing the tool again
  useEffect(() => {
    const form = formRef.current;

    if (active && form && !form.contains(document.activeElement)) {
      form.focus();
    }
  }, [active, featureId]);

  if (isPickingPlane) {
    return (
      <div className={classes.panel}>
        <h2 className={classes.title}>
          <Icon name="sketch" />
          Sketch plane
        </h2>
        {BASE_PLANES.map(({ label, plane }) => (
          <button
            className={classes.choice}
            key={plane}
            onClick={() => startSketch(plane)}
            type="button"
          >
            {label}
          </button>
        ))}
        <p className={classes.note}>Or pick a flat face of a body.</p>
        <div className={classes.actions}>
          <button onClick={cancelDraft} type="button">
            Cancel
          </button>
        </div>
      </div>
    );
  }
  if (section && isSectionOpen) {
    return <SectionPanel {...section} />;
  }
  if (measurement) {
    return <MeasurePanel {...measurement} />;
  }
  if (!feature || feature.type === 'import' || feature.type === 'sketch') {
    return null;
  }

  const features = history.present;
  const index = features.findIndex(({ id }) => id === feature.id);
  const previousFeatures = index >= 0 ? features.slice(0, index) : features;
  const error = model?.errors[feature.id];

  const getBodyOptions = (currentId: string) =>
    [
      ...new Set([
        ...(model?.bodies ?? [])
          .map(({ id }) => id)
          .filter((id) =>
            previousFeatures.some((other) => id.startsWith(other.id)),
          ),
        currentId,
      ]),
    ]
      .filter((id) => id !== '')
      .map((id) => [id, getBodyName(features, id)]);

  function changeOperation(operation: string): void {
    if (!feature) {
      return;
    }
    const change = { ...feature, operation } as Feature;

    if (
      change.type === 'extrude' &&
      operation === 'cut' &&
      isOnFace(change, previousFeatures)
    ) {
      change.distance = -Math.abs(change.distance);
    }
    updateDraft(change);
  }

  function setValue(key: string, value: unknown): void {
    updateDraft(
      feature?.type === 'extrude' && key === 'distance'
        ? setDistance(feature, value as number, previousFeatures)
        : ({ ...feature, [key]: value } as Feature),
    );
  }

  return (
    <form
      aria-label={feature.name}
      className={classes.panel}
      key={feature.id}
      onSubmit={(event) => {
        event.preventDefault();
        confirmDraft();
      }}
      ref={formRef}
      tabIndex={-1}
    >
      <h2 className={classes.title}>
        <Icon name={feature.type} />
        {feature.name}
      </h2>
      {'sketchId' in feature && (
        <SelectField
          label="Profile"
          onChange={(value) =>
            updateDraft({
              ...feature,
              // The line belongs to the previous sketch
              ...('axis' in feature &&
                typeof feature.axis === 'object' && { axis: undefined }),
              profiles: undefined,
              sketchId: value,
            })
          }
          options={[
            ...('face' in feature && feature.face
              ? [['', `Face of ${getBodyName(features, feature.face.bodyId)}`]]
              : []),
            ...previousFeatures
              .filter(({ type }) => type === 'sketch')
              .map(({ id, name }) => [id, name]),
          ]}
          value={feature.sketchId}
        />
      )}
      {feature.type === 'assemble' &&
        (['from', 'to'] as const).map((key) => {
          const seat = feature[key];

          return (
            <p className={fieldClasses.field} key={key}>
              {key === 'from' ? 'Move' : 'Onto'}
              <span>
                {seat ? getBodyName(features, seat.bodyId) : 'Click it'}
              </span>
            </p>
          );
        })}
      {'edges' in feature && (
        <p className={fieldClasses.field}>
          Edges
          <span>
            {feature.edges.length > 0
              ? `${feature.edges.length} selected`
              : 'Click them on the body'}
          </span>
        </p>
      )}
      {'bodyId' in feature && (
        <SelectField
          label="Body"
          onChange={(value) => setValue('bodyId', value)}
          options={getBodyOptions(feature.bodyId)}
          value={feature.bodyId}
        />
      )}
      {feature.type === 'mirror' && (
        <PlaneField
          onChange={(plane) => updateDraft({ ...feature, plane })}
          plane={feature.plane}
        />
      )}
      {feature.type === 'pattern' && (
        <>
          <SelectField
            label="Repeat"
            onChange={(value) => {
              const [kind, id] = value.split(' ');
              setValue('source', { id, kind });
            }}
            options={[
              ...previousFeatures
                .filter(isRepeatable)
                .map(({ id, name }) => [`feature ${id}`, name]),
              ...getBodyOptions(
                feature.source.kind === 'body' ? feature.source.id : '',
              ).map(([id, name]) => [`body ${id}`, `Whole body: ${name}`]),
            ]}
            value={`${feature.source.kind} ${feature.source.id}`}
          />
          <SelectField
            label="Layout"
            onChange={(value) => setValue('layout', value)}
            options={LAYOUTS}
            value={feature.layout}
          />
          <SelectField
            label={feature.layout === 'row' ? 'Along' : 'Axis'}
            onChange={(value) => setValue('axis', value)}
            options={[
              ...['X', 'Y', 'Z'].map((axis) => [axis, axis]),
              ...(typeof feature.axis === 'object'
                ? [['', `On ${getBodyName(features, feature.axis.bodyId)}`]]
                : []),
            ]}
            value={typeof feature.axis === 'object' ? '' : feature.axis}
          />
        </>
      )}
      {NUMBERS[feature.type]
        .filter(({ key }) => isNumberUsed(feature, key))
        .map(({ key, ...config }, fieldIndex) => (
          <NumberField
            isFocused={active && fieldIndex === 0}
            key={key}
            onChange={(value) => setValue(key, value)}
            value={(feature as unknown as Record<string, number>)[key]}
            {...config}
          />
        ))}
      {feature.type === 'revolve' && (
        <SelectField
          label="Axis"
          onChange={(value) => setValue('axis', value || undefined)}
          options={[
            ['', 'Click it'],
            ['vertical', 'Vertical'],
            ['horizontal', 'Horizontal'],
            ...(typeof feature.axis === 'object'
              ? [['line', 'Line of the sketch']]
              : []),
          ]}
          value={
            typeof feature.axis === 'object' ? 'line' : (feature.axis ?? '')
          }
        />
      )}
      {'operation' in feature &&
        !(feature.type === 'pattern' && feature.source.kind === 'feature') && (
          <SelectField
            label="Result"
            onChange={changeOperation}
            options={getOperations(feature)}
            value={feature.operation}
          />
        )}
      {'targetId' in feature && feature.operation !== 'new' && (
        <SelectField
          label="Body"
          onChange={(value) => setValue('targetId', value)}
          options={getBodyOptions(feature.targetId)}
          value={feature.targetId}
        />
      )}
      {feature.type === 'combine' && (
        <SelectField
          label="With"
          onChange={(value) => setValue('toolId', value)}
          options={getBodyOptions(feature.toolId)}
          value={feature.toolId}
        />
      )}
      {feature.type === 'assemble' && (
        <CheckboxField
          label="Flip"
          onChange={(value) => setValue('isFlipped', value)}
          value={feature.isFlipped}
        />
      )}
      {feature.type === 'extrude' && feature.operation === 'cut' && (
        <CheckboxField
          label="Through all"
          onChange={(value) => setValue('throughAll', value)}
          value={feature.throughAll}
        />
      )}
      {error && (
        <p className={classes.error} role="alert">
          {error}
        </p>
      )}
      <div className={classes.actions}>
        <button onClick={cancelDraft} type="button">
          Cancel
        </button>
        <button className={classes.confirm} type="submit">
          OK
        </button>
      </div>
    </form>
  );
};

function getOperations({ type }: Feature): string[][] {
  if (type === 'combine') {
    return OPERATIONS;
  }
  return [
    ['new', 'New body'],
    ...(type === 'mirror' || type === 'pattern'
      ? OPERATIONS.slice(0, 1)
      : OPERATIONS),
  ];
}

function isNumberUsed(feature: Feature, key: string): boolean {
  switch (feature.type) {
    case 'extrude':
      return !feature.throughAll;
    case 'pattern':
      return key !== (feature.layout === 'row' ? 'angle' : 'spacing');
    default:
      return true;
  }
}
