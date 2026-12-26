import { type ComponentChildren, type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import {
  cancelDraft,
  confirmDraft,
  startSketch,
  updateDraft,
} from '../../store/actions';
import { useCADStore } from '../../store/useCADStore';
import {
  type BasePlane,
  type Feature,
  type FeatureType,
} from '../../types/Feature';
import { isOnFace, setDistance } from '../../utils/extrusion';
import { getBodyName } from '../../utils/features';
import fieldClasses from '../Field.module.css';
import { Icon } from '../Icon';
import { NumberField } from '../NumberField';
import { MeasurePanel } from './components/MeasurePanel';
import { MIN_LENGTH } from './constants';
import classes from './FeaturePanel.module.css';

export type FeaturePanelProps = { active: boolean };

type NumberConfig = {
  key: string;
  label: string;
  max?: number;
  min?: number;
  unit?: string;
};

const BASE_PLANES: { label: string; plane: BasePlane }[] = [
  { label: 'Top (XY)', plane: 'XY' },
  { label: 'Front (XZ)', plane: 'XZ' },
  { label: 'Right (YZ)', plane: 'YZ' },
];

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
  move: [
    ...POSITION,
    { key: 'rotationX', label: 'Rotation X', unit: '°' },
    { key: 'rotationY', label: 'Rotation Y', unit: '°' },
    { key: 'rotationZ', label: 'Rotation Z', unit: '°' },
  ],
  revolve: [{ key: 'angle', label: 'Angle', max: 360, min: 1, unit: '°' }],
  sketch: [],
  sphere: [DIAMETER, ...POSITION],
};

const OPERATIONS = [
  ['join', 'Join'],
  ['cut', 'Cut'],
  ['intersect', 'Intersect'],
];

/** Settings of the feature being created or edited. */
export const FeaturePanel: FunctionComponent<FeaturePanelProps> = ({
  active,
}) => {
  const { draft, history, isPickingPlane, measurement, model } = useCADStore();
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

  function setValue(
    key: string,
    value: boolean | number | string | undefined,
  ): void {
    updateDraft(
      feature?.type === 'extrude' && key === 'distance'
        ? setDistance(feature, value as number, previousFeatures)
        : ({ ...feature, [key]: value } as Feature),
    );
  }

  function renderCheckbox(
    label: string,
    key: string,
    isChecked: boolean,
  ): ComponentChildren {
    return (
      <label className={fieldClasses.field}>
        {label}
        <input
          checked={isChecked}
          onChange={({ currentTarget }) => setValue(key, currentTarget.checked)}
          type="checkbox"
        />
      </label>
    );
  }

  function renderSelect(
    label: string,
    value: string,
    options: string[][],
    onChange: (value: string) => void,
  ): ComponentChildren {
    return (
      <label className={fieldClasses.field}>
        {label}
        <select
          onChange={({ currentTarget }) => onChange(currentTarget.value)}
          value={value}
        >
          {options.map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      </label>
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
      {'sketchId' in feature &&
        renderSelect(
          'Profile',
          feature.sketchId,
          [
            ...('face' in feature && feature.face
              ? [['', `Face of ${getBodyName(features, feature.face.bodyId)}`]]
              : []),
            ...previousFeatures
              .filter(({ type }) => type === 'sketch')
              .map(({ id, name }) => [id, name]),
          ],
          (value) =>
            updateDraft({
              ...feature,
              // The line belongs to the previous sketch
              ...('axis' in feature &&
                typeof feature.axis === 'object' && { axis: undefined }),
              profiles: undefined,
              sketchId: value,
            }),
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
      {feature.type === 'move' &&
        renderSelect(
          'Body',
          feature.bodyId,
          getBodyOptions(feature.bodyId),
          (value) => setValue('bodyId', value),
        )}
      {NUMBERS[feature.type].map(({ key, ...config }, fieldIndex) =>
        key === 'distance' &&
        feature.type === 'extrude' &&
        feature.throughAll ? null : (
          <NumberField
            isFocused={active && fieldIndex === 0}
            key={key}
            onChange={(value) => setValue(key, value)}
            value={(feature as unknown as Record<string, number>)[key]}
            {...config}
          />
        ),
      )}
      {feature.type === 'revolve' &&
        renderSelect(
          'Axis',
          typeof feature.axis === 'object' ? 'line' : (feature.axis ?? ''),
          [
            ['', 'Click it'],
            ['vertical', 'Vertical'],
            ['horizontal', 'Horizontal'],
            ...(typeof feature.axis === 'object'
              ? [['line', 'Line of the sketch']]
              : []),
          ],
          (value) => setValue('axis', value || undefined),
        )}
      {'operation' in feature &&
        renderSelect(
          'Result',
          feature.operation,
          feature.type === 'combine'
            ? OPERATIONS
            : [['new', 'New body'], ...OPERATIONS],
          changeOperation,
        )}
      {'operation' in feature &&
        feature.operation !== 'new' &&
        renderSelect(
          'Body',
          feature.targetId,
          getBodyOptions(feature.targetId),
          (value) => setValue('targetId', value),
        )}
      {feature.type === 'combine' &&
        renderSelect(
          'With',
          feature.toolId,
          getBodyOptions(feature.toolId),
          (value) => setValue('toolId', value),
        )}
      {feature.type === 'assemble' &&
        renderCheckbox('Flip', 'isFlipped', feature.isFlipped)}
      {feature.type === 'extrude' &&
        feature.operation === 'cut' &&
        renderCheckbox('Through all', 'throughAll', feature.throughAll)}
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
