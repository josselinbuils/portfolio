import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import {
  cancelDraft,
  confirmDraft,
  setSketch,
  startSketch,
  updateDraft,
} from '../../store/actions';
import { isRepeatable } from '../../store/createFeature';
import { useCADStore } from '../../store/useCADStore';
import {
  type Feature,
  type FeatureType,
  type RevolveAxis,
} from '../../types/Feature';
import {
  getBodyGroups,
  getFollowedIds,
  getFollowers,
  getGroupBodyIds,
} from '../../utils/bodyGroups';
import { createCut } from '../../utils/cutAxis';
import { isOnFace } from '../../utils/extrusion';
import { getBodyName } from '../../utils/features';
import { formatMeasure } from '../../utils/formatMeasure';
import { CheckboxField } from '../CheckboxField';
import fieldClasses from '../Field.module.css';
import { NumberField } from '../NumberField';
import { SelectField } from '../SelectField';
import { ExtentFields } from './components/ExtentFields';
import { HoleFields } from './components/HoleFields';
import { LookPanel } from './components/LookPanel';
import { MeasurePanel } from './components/MeasurePanel';
import { MoreFields } from './components/MoreFields';
import { PanelTitle } from './components/PanelTitle';
import { PartPanel } from './components/PartPanel';
import { PlaneField } from './components/PlaneField';
import { PrintPanel } from './components/PrintPanel';
import { ScrewFields } from './components/ScrewFields';
import { SectionPanel } from './components/SectionPanel';
import { ThreadFields } from './components/ThreadFields';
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
  deleteBody: [],
  deleteFace: [],
  extrude: [],
  fillet: [{ key: 'size', label: 'Radius', min: MIN_LENGTH }],
  hole: [],
  hollow: [{ key: 'thickness', label: 'Thickness', min: MIN_LENGTH }],
  import: [],
  lid: [
    { key: 'height', label: 'Cut at', min: MIN_LENGTH },
    { key: 'lip', label: 'Lip', min: MIN_LENGTH },
    { key: 'pin', label: 'Pins', min: MIN_LENGTH },
    { key: 'gap', label: 'Gap', min: 0 },
  ],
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
  scale: [{ key: 'factor', label: 'Factor', max: 1000, min: 0.001, unit: '' }],
  screw: [],
  sketch: [],
  sphere: [DIAMETER, ...POSITION],
  thread: [],
};

const JOINS = [
  ['lip', 'Lip'],
  ['pins', 'Pins'],
  ['none', 'None'],
];

const JOIN_NUMBERS = {
  lip: ['height', 'lip', 'gap'],
  none: ['height'],
  pins: ['height', 'pin', 'gap'],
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
    paintedBodyId,
    printedBodyId,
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
        <PanelTitle icon="sketch">Sketch plane</PanelTitle>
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
  if (paintedBodyId !== undefined) {
    return <LookPanel bodyId={paintedBodyId} />;
  }
  if (printedBodyId !== undefined) {
    return <PrintPanel />;
  }
  if (feature?.type === 'import' && feature.part?.id) {
    return (
      <PartPanel
        formRef={formRef}
        key={feature.id}
        name={feature.name}
        partId={feature.part.id}
      />
    );
  }
  if (!feature || feature.type === 'import' || feature.type === 'sketch') {
    return null;
  }

  const features = history.present;
  const index = features.findIndex(({ id }) => id === feature.id);
  const previousFeatures = index >= 0 ? features.slice(0, index) : features;
  const error = model?.errors[feature.id];

  const bodies = model?.pickableBodies ?? model?.bodies ?? [];
  const movedId =
    (feature.type === 'assemble' && feature.from?.bodyId) ||
    ((feature.type === 'move' || feature.type === 'scale') && feature.bodyId) ||
    '';

  const isMovingAll = feature.type === 'move' && feature.isAll;
  const bodyIds = bodies.map(({ id }) => id);
  const groups = getBodyGroups(features, bodyIds);
  const movedGroups = (groups.get(movedId) ?? []).map(({ id, name }) => {
    const file = features.find((other) => other.id === id);
    const fileLabel =
      file?.type === 'screw' ? 'All the screws' : 'Whole import';

    return {
      bodyIds: getGroupBodyIds(groups, id),
      id,
      label: file ? fileLabel : `All of ${name}`,
    };
  });
  const followedIds =
    feature.type === 'assemble' ||
    feature.type === 'move' ||
    feature.type === 'scale'
      ? getFollowedIds(features, bodyIds, movedId, feature).filter((id) =>
          bodyIds.includes(id),
        )
      : [];
  const isWholeGroup = movedGroups.some(
    (group) =>
      group.bodyIds.length === followedIds.length &&
      group.bodyIds.every((id) => followedIds.includes(id)),
  );

  const getBodyOptions = (currentId: string) =>
    [
      ...new Set([
        ...bodies
          .map(({ id }) => id)
          .filter((id) =>
            previousFeatures.some((other) => id.startsWith(other.id)),
          ),
        currentId,
      ]),
    ].map((id) => [id, id ? getBodyName(features, id) : 'Click it']);

  function changeOperation(operation: string): void {
    if (!feature) {
      return;
    }
    const change = { ...feature, operation } as Feature;

    if (
      change.type === 'extrude' &&
      operation === 'cut' &&
      !change.isSymmetric &&
      !change.otherSide &&
      isOnFace(change, previousFeatures)
    ) {
      change.distance = -Math.abs(change.distance);
    }
    updateDraft(change);
  }

  function setValue(key: string, value: unknown): void {
    updateDraft({ ...feature, [key]: value } as Feature);
  }

  /** Without bodies, nothing follows the one that moves. */
  function setFollowedIds(ids?: string[]): void {
    const followers = ids
      ? getFollowers(features, bodyIds, movedId, ids)
      : { isWhole: false, otherBodyIds: undefined };

    updateDraft({
      ...feature,
      ...followers,
      ...(feature?.type === 'assemble' &&
        feature.to &&
        ids?.includes(feature.to.bodyId) && { to: undefined }),
    } as Feature);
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
      <PanelTitle icon={feature.type}>{feature.name}</PanelTitle>
      {'sketchId' in feature && (
        <SelectField
          label="Profile"
          onChange={(value) => setSketch(value)}
          options={[
            ...('face' in feature && feature.face
              ? [['', `Face of ${getBodyName(features, feature.face.bodyId)}`]]
              : feature.sketchId === ''
                ? [['', 'Click it']]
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
      {'faces' in feature && (
        <p className={fieldClasses.field}>
          {feature.type === 'hollow' ? 'Open faces' : 'Faces'}
          <span>
            {feature.faces.length > 0
              ? `${feature.faces.length} selected`
              : feature.type === 'hollow'
                ? 'None'
                : 'Click them on the body'}
          </span>
        </p>
      )}
      {feature.type === 'deleteBody' &&
        // The ones that are kept can still be deleted again
        getDeletedIds(features, feature.id).map((id) => (
          <CheckboxField
            key={id}
            label={getBodyName(features, id)}
            onChange={(isDeleted) =>
              updateDraft({
                ...feature,
                bodyIds: isDeleted
                  ? [...feature.bodyIds, id]
                  : feature.bodyIds.filter((other) => other !== id),
              })
            }
            value={feature.bodyIds.includes(id)}
          />
        ))}
      {feature.type === 'move' &&
        bodies.length > (movedGroups.at(0)?.bodyIds.length ?? 1) && (
          <CheckboxField
            label="All bodies"
            onChange={(isAll) => setValue('isAll', isAll)}
            value={feature.isAll ?? false}
          />
        )}
      {'bodyId' in feature && !isMovingAll && (
        <SelectField
          label="Body"
          onChange={(bodyId) =>
            updateDraft({
              ...feature,
              ...('isWhole' in feature &&
                feature.isWhole &&
                getFollowers(features, bodyIds, bodyId)),
              bodyId,
              ...('faces' in feature && { faces: [] }),
              ...(feature.type === 'lid' &&
                createCut({ bodyId, plane: feature.plane }, bodies, feature)),
            })
          }
          options={getBodyOptions(feature.bodyId)}
          value={feature.bodyId}
        />
      )}
      {followedIds.length > 0 &&
        !isMovingAll &&
        movedGroups.map((group, depth) => (
          <CheckboxField
            key={group.id}
            label={group.label}
            onChange={(isFollowing) =>
              setFollowedIds(
                (isFollowing ? group : movedGroups.at(depth + 1))?.bodyIds,
              )
            }
            value={group.bodyIds.every((id) => followedIds.includes(id))}
          />
        ))}
      {followedIds.length > 1 && !isMovingAll && !isWholeGroup && (
        <CheckboxField
          label={`With ${followedIds.length - 1} more`}
          onChange={() => setFollowedIds()}
          value
        />
      )}
      {feature.type === 'hole' && <HoleFields feature={feature} />}
      {feature.type === 'screw' && <ScrewFields feature={feature} />}
      {feature.type === 'thread' && <ThreadFields feature={feature} />}
      {feature.type === 'mirror' && (
        <PlaneField
          onChange={(plane) => updateDraft({ ...feature, plane })}
          plane={feature.plane}
        />
      )}
      {feature.type === 'lid' && (
        <>
          <PlaneField
            onChange={(plane) =>
              updateDraft({
                ...feature,
                ...createCut(
                  { bodyId: feature.bodyId, plane },
                  bodies,
                  feature,
                ),
              })
            }
            plane={feature.plane}
          />
          <SelectField
            label="Join"
            onChange={(value) => setValue('join', value)}
            options={JOINS}
            value={feature.join}
          />
        </>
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
      {feature.type === 'scale' &&
        model?.pivot &&
        ['X', 'Y', 'Z'].map((label, axis) => (
          <p className={fieldClasses.field} key={label}>
            Size {label}
            <span>
              {formatMeasure(model.pivot!.size[axis] * feature.factor)}
            </span>
          </p>
        ))}
      {feature.type === 'extrude' && (
        <ExtentFields
          extrusion={feature}
          features={previousFeatures}
          isFocused={active}
        />
      )}
      {feature.type === 'revolve' && (
        <SelectField
          label="Axis"
          onChange={(value) => setValue('axis', value || undefined)}
          options={[
            ['', 'Click it'],
            ...(feature.sketchId === ''
              ? []
              : [
                  ['vertical', 'Vertical'],
                  ['horizontal', 'Horizontal'],
                ]),
            ...(typeof feature.axis === 'object'
              ? [['picked', getAxisName(feature.axis, features)]]
              : []),
          ]}
          value={
            typeof feature.axis === 'object' ? 'picked' : (feature.axis ?? '')
          }
        />
      )}
      {feature.type === 'revolve' && Math.abs(feature.angle) < 360 && (
        <>
          <CheckboxField
            label="Flip"
            onChange={(value) => setValue('isFlipped', value)}
            value={feature.isFlipped ?? false}
          />
          <CheckboxField
            label="Symmetric"
            onChange={(value) => setValue('isSymmetric', value)}
            value={feature.isSymmetric ?? false}
          />
        </>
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
      {(feature.type === 'extrude' || feature.type === 'revolve') && (
        <MoreFields
          bodies={getBodyOptions(feature.targetId)}
          feature={feature}
          features={previousFeatures}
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

function getAxisName(
  axis: Exclude<RevolveAxis, string>,
  features: Feature[],
): string {
  if ('bodyId' in axis) {
    const name = getBodyName(features, axis.bodyId);
    return axis.kind === 'edge' ? `Edge of ${name}` : `Round face of ${name}`;
  }
  const sketch =
    'sketchId' in axis && features.find(({ id }) => id === axis.sketchId);

  return `Line of ${sketch ? sketch.name : 'the sketch'}`;
}

function getDeletedIds(features: Feature[], featureId: string): string[] {
  const deletion = features.find(({ id }) => id === featureId);

  return deletion?.type === 'deleteBody' ? deletion.bodyIds : [];
}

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
    case 'lid':
      return JOIN_NUMBERS[feature.join].includes(key);
    case 'pattern':
      return key !== (feature.layout === 'row' ? 'angle' : 'spacing');
    default:
      return true;
  }
}
