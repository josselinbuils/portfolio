import { faFile } from '@fortawesome/free-regular-svg-icons/faFile';
import { faFolderOpen } from '@fortawesome/free-regular-svg-icons/faFolderOpen';
import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons/faCircleInfo';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faShapes } from '@fortawesome/free-solid-svg-icons/faShapes';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { type PropsWithChildren } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { FEATURE_LABELS } from '../../constants';
import {
  addConstraint,
  cancelDraft,
  confirmDraft,
  exportDocument,
  importDocument,
  openDocument,
  redoLast,
  selectSketchTool,
  startFeature,
  toggleConstruction,
  toggleMeasuring,
  toggleSection,
  undoLast,
} from '../../store/actions';
import { type StartableType } from '../../store/createFeature';
import { SAMPLE_FEATURES } from '../../store/sampleFeatures';
import { type SketchTool, useCADStore } from '../../store/useCADStore';
import {
  CONSTRAINT_RULES,
  type ConstraintType,
} from '../../utils/sketchConstraints';
import { getDrawnShapes } from '../../utils/sketchEntities';
import { Icon } from '../Icon';
import { AboutDialog } from './components/AboutDialog';
import classes from './Ribbon.module.css';

type FeatureTool = {
  key?: string;
  type: StartableType;
};

const CREATION_TOOLS: FeatureTool[] = [
  { key: 'S', type: 'sketch' },
  { key: 'E', type: 'extrude' },
  { type: 'revolve' },
];
const MODIFICATION_TOOLS: FeatureTool[] = [
  { key: 'F', type: 'fillet' },
  { type: 'chamfer' },
  { type: 'combine' },
  { key: 'M', type: 'move' },
  { key: 'J', type: 'assemble' },
  { type: 'mirror' },
  { type: 'pattern' },
];
const SKETCH_TOOLS: { key: string; label: string; tool: SketchTool }[] = [
  { key: 'V', label: 'Select', tool: 'select' },
  { key: 'R', label: 'Rectangle', tool: 'rectangle' },
  { key: 'C', label: 'Circle', tool: 'circle' },
  { key: 'L', label: 'Line', tool: 'line' },
  { key: 'U', label: 'Curve', tool: 'arc' },
  { key: 'F', label: 'Fillet', tool: 'fillet' },
  { key: 'T', label: 'Trim', tool: 'trim' },
  { key: 'D', label: 'Dimension', tool: 'size' },
];
const CONSTRAINTS: ConstraintType[] = [
  'horizontal',
  'coincident',
  'parallel',
  'equal',
  'midpoint',
  'vertical',
  'tangent',
  'perpendicular',
  'concentric',
  'fix',
];

export const Ribbon: FunctionComponent = () => {
  const {
    draft,
    history,
    isPickingPlane,
    measurement,
    section,
    selectedEntities,
    sketchTool,
  } = useCADStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const activeType = isPickingPlane ? 'sketch' : draft?.present.type;
  const { future, past } = draft ?? history;
  const selectedShapes =
    draft?.present.type === 'sketch'
      ? getDrawnShapes(draft.present.shapes, selectedEntities)
      : [];

  function handleFile(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;

    [...(input.files ?? [])].forEach(importDocument);
    input.value = '';
  }

  function renderFeatureTools(tools: FeatureTool[]) {
    return tools.map(({ key, type }) => (
      <button
        aria-pressed={activeType === type}
        className={classes.tool}
        key={type}
        onClick={() => startFeature(type)}
        title={key ? `${FEATURE_LABELS[type]} (${key})` : FEATURE_LABELS[type]}
        type="button"
      >
        <Icon name={type} />
        {FEATURE_LABELS[type]}
      </button>
    ));
  }

  return (
    <div aria-label="CAD tools" className={classes.ribbon} role="toolbar">
      {draft?.present.type === 'sketch' ? (
        <>
          <Group label="Draw">
            {SKETCH_TOOLS.map(({ key, label, tool }) => (
              <button
                aria-pressed={sketchTool === tool}
                className={classes.tool}
                key={tool}
                onClick={() => selectSketchTool(tool)}
                title={`${label} (${key})`}
                type="button"
              >
                <Icon name={tool} />
                {label}
              </button>
            ))}
            <button
              aria-pressed={
                selectedShapes.length > 0 &&
                selectedShapes.every(({ construction }) => construction)
              }
              className={classes.tool}
              onClick={toggleConstruction}
              title="Construction (X)"
              type="button"
            >
              <Icon name="construction" />
              Construction
            </button>
          </Group>
          <Group className={classes.constraints} label="Constrain">
            {CONSTRAINTS.map((type) => {
              const { label, needs } = CONSTRAINT_RULES[type];

              return (
                <button
                  aria-label={label}
                  aria-pressed={sketchTool === type}
                  className={classes.constraint}
                  key={type}
                  onClick={() => addConstraint(type)}
                  title={`${label}: select ${needs}`}
                  type="button"
                >
                  <Icon name={type} />
                </button>
              );
            })}
          </Group>
          <Group label="Sketch">
            <button
              className={cn(classes.tool, classes.finish)}
              onClick={confirmDraft}
              title="Finish the sketch (Enter)"
              type="button"
            >
              <FontAwesomeIcon icon={faCheck} />
              Finish
            </button>
            <button
              className={classes.tool}
              onClick={cancelDraft}
              title="Cancel (Esc)"
              type="button"
            >
              <FontAwesomeIcon icon={faXmark} />
              Cancel
            </button>
          </Group>
        </>
      ) : (
        <>
          <Group label="Create">{renderFeatureTools(CREATION_TOOLS)}</Group>
          <Group label="Modify">{renderFeatureTools(MODIFICATION_TOOLS)}</Group>
          <Group label="Inspect">
            <button
              aria-pressed={measurement !== undefined}
              className={classes.tool}
              onClick={toggleMeasuring}
              title="Measure (I)"
              type="button"
            >
              <Icon name="measure" />
              Measure
            </button>
            <button
              aria-pressed={section !== undefined}
              className={classes.tool}
              onClick={toggleSection}
              title="Section: see inside the bodies (K)"
              type="button"
            >
              <Icon name="section" />
              Section
            </button>
          </Group>
        </>
      )}
      <Group className={classes.end} label="History">
        <button
          className={classes.tool}
          disabled={past.length === 0}
          onClick={undoLast}
          title="Undo (⌘Z)"
          type="button"
        >
          <FontAwesomeIcon icon={faRotateLeft} />
          Undo
        </button>
        <button
          className={classes.tool}
          disabled={future.length === 0}
          onClick={redoLast}
          title="Redo (⌘⇧Z)"
          type="button"
        >
          <FontAwesomeIcon icon={faRotateRight} />
          Redo
        </button>
      </Group>
      <Group
        className={cn({ [classes.optional]: draft?.present.type === 'sketch' })}
        label="File"
      >
        <button
          className={classes.tool}
          onClick={() => openDocument([])}
          title="New document"
          type="button"
        >
          <FontAwesomeIcon icon={faFile} />
          New
        </button>
        <button
          className={classes.tool}
          onClick={() => openDocument(SAMPLE_FEATURES)}
          title="Open the sample part"
          type="button"
        >
          <FontAwesomeIcon icon={faShapes} />
          Sample
        </button>
        <button
          className={classes.tool}
          onClick={() => fileInputRef.current?.click()}
          title="Import STEP or STL files, or drop them in the window"
          type="button"
        >
          <FontAwesomeIcon icon={faFolderOpen} />
          Import
        </button>
        <button
          className={classes.tool}
          onClick={() => exportDocument('step')}
          title="Export the visible bodies as STEP (⌘S)"
          type="button"
        >
          <FontAwesomeIcon icon={faDownload} />
          STEP
        </button>
        <button
          className={classes.tool}
          onClick={() => exportDocument('stl')}
          title="Export the visible bodies as STL"
          type="button"
        >
          <FontAwesomeIcon icon={faDownload} />
          STL
        </button>
        <button
          className={classes.tool}
          onClick={() => setIsAboutOpen(true)}
          title="About, and licenses"
          type="button"
        >
          <FontAwesomeIcon icon={faCircleInfo} />
          About
        </button>
      </Group>
      <input
        accept=".step,.stl,.stp"
        aria-label="STEP or STL files"
        className={classes.fileInput}
        multiple
        onChange={handleFile}
        ref={fileInputRef}
        tabIndex={-1}
        type="file"
      />
      {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
    </div>
  );
};

type GroupProps = PropsWithChildren<{ className?: string; label: string }>;

const Group: FunctionComponent<GroupProps> = ({
  children,
  className,
  label,
}) => (
  <div aria-label={label} className={cn(classes.group, className)} role="group">
    {children}
  </div>
);
