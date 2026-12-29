import { faFile } from '@fortawesome/free-regular-svg-icons/faFile';
import { faFloppyDisk } from '@fortawesome/free-regular-svg-icons/faFloppyDisk';
import { faFolderOpen } from '@fortawesome/free-regular-svg-icons/faFolderOpen';
import { faCheck } from '@fortawesome/free-solid-svg-icons/faCheck';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons/faCircleInfo';
import { faCubes } from '@fortawesome/free-solid-svg-icons/faCubes';
import { faDownload } from '@fortawesome/free-solid-svg-icons/faDownload';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faShapes } from '@fortawesome/free-solid-svg-icons/faShapes';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { type PropsWithChildren } from 'preact/compat';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { FEATURE_LABELS } from '../../constants';
import {
  addConstraint,
  cancelDraft,
  confirmDraft,
  insertFiles,
  openDocument,
  openFile,
  pickDocument,
  pickPicture,
  redoLast,
  selectSketchTool,
  startFeature,
  toggleConstruction,
  toggleMeasuring,
  togglePrintCheck,
  toggleSection,
  undoLast,
} from '../../store/actions';
import { type StartableType } from '../../store/createFeature';
import { isUsingTool } from '../../store/isUsingTool';
import { leaveDocument, saveProject } from '../../store/projectActions';
import { type SketchTool, useCADStore } from '../../store/useCADStore';
import { useProjectStore } from '../../store/useProjectStore';
import {
  CONSTRAINT_RULES,
  type ConstraintType,
} from '../../utils/sketchConstraints';
import { getShapes, isUsed } from '../../utils/sketchEntities';
import { ExportButton } from '../ExportButton/ExportButton';
import { Icon } from '../Icon';
import { AboutDialog } from './components/AboutDialog';
import { SamplesDialog } from './components/SamplesDialog';
import classes from './Ribbon.module.css';

type FeatureTool = {
  key?: string;
  /** Shorter than the name of the step. */
  label?: string;
  type: StartableType;
};

type SketchToolItem = { key: string; label: string; tool: SketchTool };

const CREATION_TOOLS: FeatureTool[] = [
  { key: 'S', type: 'sketch' },
  { key: 'E', type: 'extrude' },
  { type: 'revolve' },
];
const MODIFICATION_TOOLS: FeatureTool[] = [
  { key: 'F', type: 'fillet' },
  { type: 'chamfer' },
  { key: 'H', type: 'hollow' },
  { label: 'Lid', type: 'lid' },
  { type: 'combine' },
  { label: 'Hole', type: 'hole' },
  { type: 'thread' },
  { type: 'scale' },
];
const REPETITION_TOOLS: FeatureTool[] = [
  { type: 'mirror' },
  { type: 'pattern' },
];
const ASSEMBLY_TOOLS: FeatureTool[] = [
  { key: 'M', type: 'move' },
  { key: 'J', type: 'assemble' },
];
const DRAWING_TOOLS: SketchToolItem[] = [
  { key: 'L', label: 'Line', tool: 'line' },
  { key: 'R', label: 'Rectangle', tool: 'rectangle' },
  { key: 'C', label: 'Circle', tool: 'circle' },
  { key: 'U', label: 'Curve', tool: 'arc' },
  { key: 'S', label: 'Spline', tool: 'spline' },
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
  const cadState = useCADStore();
  const {
    draft,
    history,
    isPickingPlane,
    measurement,
    printedBodyId,
    section,
    selectedEntities,
    sketchTool,
  } = cadState;
  const isSignedIn = useProjectStore((state) => state.isSignedIn);
  const [areSamplesOpen, setAreSamplesOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);

  const activeType = isPickingPlane ? 'sketch' : draft?.present.type;
  const isSketching = draft?.present.type === 'sketch';
  const { future, past } = draft ?? history;
  const selectedShapes =
    draft?.present.type === 'sketch'
      ? getShapes(draft.present.shapes, selectedEntities)
      : [];

  function renderFeatureTools(tools: FeatureTool[]) {
    return tools.map(({ key, label, type }) => (
      <button
        aria-pressed={activeType === type}
        className={classes.tool}
        key={type}
        onClick={() => startFeature(type)}
        title={key ? `${FEATURE_LABELS[type]} (${key})` : FEATURE_LABELS[type]}
        type="button"
      >
        <Icon name={type} />
        {label ?? FEATURE_LABELS[type]}
      </button>
    ));
  }

  function renderSketchTool({ key, label, tool }: SketchToolItem) {
    return (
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
    );
  }

  return (
    <div aria-label="CAD tools" className={classes.ribbon} role="toolbar">
      <div className={classes.tools}>
        {isSketching ? (
          <>
            <Group label="Select">
              {renderSketchTool({ key: 'V', label: 'Select', tool: 'select' })}
            </Group>
            <Group label="Draw">{DRAWING_TOOLS.map(renderSketchTool)}</Group>
            <Group label="Reuse">
              {renderSketchTool({
                key: 'P',
                label: 'Project',
                tool: 'project',
              })}
              <button
                aria-pressed={sketchTool === 'picture'}
                className={classes.tool}
                onClick={() => void pickPicture()}
                title="Picture: trace what is not transparent in it (I)"
                type="button"
              >
                <Icon name="picture" />
                Picture
              </button>
            </Group>
            <Group label="Modify">
              {renderSketchTool({ key: 'F', label: 'Fillet', tool: 'fillet' })}
              {renderSketchTool({ key: 'T', label: 'Trim', tool: 'trim' })}
              <button
                aria-pressed={
                  selectedShapes.length > 0 && !selectedShapes.some(isUsed)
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
            <Group label="Constrain">
              {renderSketchTool({
                key: 'D',
                label: 'Dimension',
                tool: 'size',
              })}
              <div className={classes.constraints}>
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
              </div>
            </Group>
          </>
        ) : (
          <>
            <Group label="Select">
              <button
                aria-pressed={!isUsingTool(cadState)}
                className={classes.tool}
                onClick={cancelDraft}
                title="Select (V)"
                type="button"
              >
                <Icon name="select" />
                Select
              </button>
            </Group>
            <Group label="Create">{renderFeatureTools(CREATION_TOOLS)}</Group>
            <Group label="Modify">
              {renderFeatureTools(MODIFICATION_TOOLS)}
            </Group>
            <Group label="Repeat">{renderFeatureTools(REPETITION_TOOLS)}</Group>
            <Group label="Assemble">
              <button
                className={classes.tool}
                onClick={() => void insertFiles()}
                title="Insert STEP, STL or 3MF files in this project. They can be dropped in the window too."
                type="button"
              >
                <Icon name="import" />
                Insert
              </button>
              {renderFeatureTools(ASSEMBLY_TOOLS)}
            </Group>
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
              <button
                aria-pressed={printedBodyId !== undefined}
                className={classes.tool}
                onClick={togglePrintCheck}
                title="Print check: see what would go wrong on a 3D printer (P)"
                type="button"
              >
                <Icon name="printCheck" />
                Print check
              </button>
            </Group>
          </>
        )}
      </div>
      {isSketching && (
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
      )}
      <div className={classes.end}>
        <Group
          className={cn(classes.compact, {
            [classes.tight]: isSketching,
          })}
          label="History"
        >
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
          className={cn(classes.compact, {
            [classes.optional]: isSketching,
          })}
          label="File"
        >
          <button
            className={classes.tool}
            onClick={() =>
              leaveDocument(() => {
                openDocument([]);
                startFeature('sketch');
              })
            }
            title="New document"
            type="button"
          >
            <FontAwesomeIcon icon={faFile} />
            New
          </button>
          <button
            className={classes.tool}
            onClick={() => void openPickedFile()}
            title="Open a project, or a STEP, STL or 3MF file as a new one"
            type="button"
          >
            <FontAwesomeIcon icon={faFolderOpen} />
            Open
          </button>
          {isSignedIn ? (
            <button
              className={classes.tool}
              onClick={() =>
                useProjectStore.setState({ dialog: { kind: 'projects' } })
              }
              title="Your projects saved online, and the samples"
              type="button"
            >
              <FontAwesomeIcon icon={faCubes} />
              Projects
            </button>
          ) : (
            <button
              className={classes.tool}
              onClick={() => setAreSamplesOpen(true)}
              title="Open a sample"
              type="button"
            >
              <FontAwesomeIcon icon={faShapes} />
              Samples
            </button>
          )}
          <button
            className={classes.tool}
            onClick={() => void saveProject()}
            title={isSignedIn ? 'Save online (⌘S)' : 'Save the project (⌘S)'}
            type="button"
          >
            <FontAwesomeIcon icon={faFloppyDisk} />
            Save
          </button>
          <ExportButton
            className={classes.tool}
            title="Export the visible bodies as STEP, STL or 3MF, or the project"
          >
            <FontAwesomeIcon icon={faDownload} />
            Export
          </ExportButton>
        </Group>
        {!isSketching && (
          <Group className={classes.compact} label="Help">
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
        )}
      </div>
      {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
      {areSamplesOpen && (
        <SamplesDialog onClose={() => setAreSamplesOpen(false)} />
      )}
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

async function openPickedFile(): Promise<void> {
  const file = await pickDocument();

  if (file) {
    leaveDocument(() => openFile(file));
  }
}
