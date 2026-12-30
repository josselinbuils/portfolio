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
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useMediaQuery } from '@/platform/hooks/useMediaQuery';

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
  startRender,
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
import { LibraryDialog } from './components/LibraryDialog/LibraryDialog';
import { SamplesDialog } from './components/SamplesDialog';
import {
  type Tool,
  ToolGroup,
  type ToolGroupProps,
} from './components/ToolGroup';
import classes from './Ribbon.module.css';

type SketchToolItem = {
  isRare?: boolean;
  label: string;
  shortcut: string;
  tool: SketchTool;
};

/** Fingers scroll through all the tools instead. */
const MENU_QUERY = '(min-width: 600px) and (not (pointer: coarse))';

const DRAWING_TOOLS: SketchToolItem[] = [
  { label: 'Line', shortcut: 'L', tool: 'line' },
  { label: 'Rectangle', shortcut: 'R', tool: 'rectangle' },
  { label: 'Circle', shortcut: 'C', tool: 'circle' },
  { isRare: true, label: 'Curve', shortcut: 'U', tool: 'arc' },
  { isRare: true, label: 'Spline', shortcut: 'S', tool: 'spline' },
  { isRare: true, label: 'Project', shortcut: 'P', tool: 'project' },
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
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const hasMenu = useMediaQuery(MENU_QUERY);

  const activeType = isPickingPlane ? 'sketch' : draft?.present.type;
  const isSketching = draft?.present.type === 'sketch';
  const { future, past } = draft ?? history;
  const selectedShapes =
    draft?.present.type === 'sketch'
      ? getShapes(draft.present.shapes, selectedEntities)
      : [];

  const createFeatureTool = (
    type: StartableType,
    tool?: Partial<Tool>,
  ): Tool => ({
    icon: <Icon name={type} />,
    isActive: activeType === type,
    label: FEATURE_LABELS[type],
    onClick: () => startFeature(type),
    title: FEATURE_LABELS[type],
    ...tool,
  });

  const rareCreationTools = [
    createFeatureTool('hole', { isRare: true, label: 'Hole' }),
    createFeatureTool('thread', { isRare: true }),
    createFeatureTool('mirror', { isRare: true }),
    createFeatureTool('pattern', { isRare: true }),
  ];

  const createSketchTool = ({ tool, ...item }: SketchToolItem): Tool => ({
    icon: <Icon name={tool} />,
    isActive: sketchTool === tool,
    onClick: () => selectSketchTool(tool),
    ...item,
  });

  const getEndClass = (sketchClass: string) =>
    hasMenu
      ? classes.shrinkable
      : cn(classes.compact, isSketching && sketchClass);

  const renderGroup = (
    label: string,
    tools: ToolGroupProps['tools'],
    className?: string,
  ) => (
    <ToolGroup
      className={className}
      hasMenu={hasMenu}
      label={label}
      tools={tools}
    />
  );

  return (
    <div aria-label="CAD tools" className={classes.ribbon} role="toolbar">
      <div className={classes.tools}>
        {isSketching ? (
          <>
            {renderGroup('Select', [
              createSketchTool({
                label: 'Select',
                shortcut: 'V',
                tool: 'select',
              }),
            ])}
            {renderGroup('Draw', [
              ...DRAWING_TOOLS.map(createSketchTool),
              {
                icon: <Icon name="picture" />,
                isActive: sketchTool === 'picture',
                isRare: true,
                label: 'Picture',
                onClick: () => void pickPicture(),
                shortcut: 'I',
                title: 'Picture: trace what is not transparent in it',
              },
            ])}
            {renderGroup('Modify', [
              createSketchTool({
                label: 'Fillet',
                shortcut: 'F',
                tool: 'fillet',
              }),
              createSketchTool({ label: 'Trim', shortcut: 'T', tool: 'trim' }),
              {
                icon: <Icon name="construction" />,
                isActive:
                  selectedShapes.length > 0 && !selectedShapes.some(isUsed),
                isRare: true,
                label: 'Construction',
                onClick: toggleConstruction,
                shortcut: 'X',
              },
            ])}
            {renderGroup('Constrain', [
              createSketchTool({
                label: 'Dimension',
                shortcut: 'D',
                tool: 'size',
              }),
              <div className={classes.constraints} key="constraints">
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
              </div>,
            ])}
          </>
        ) : (
          <>
            {renderGroup('Select', [
              {
                icon: <Icon name="select" />,
                isActive: !isUsingTool(cadState),
                label: 'Select',
                onClick: cancelDraft,
                shortcut: 'V',
              },
            ])}
            {renderGroup('Create', [
              createFeatureTool('sketch', { shortcut: 'S' }),
              createFeatureTool('extrude', { shortcut: 'E' }),
              createFeatureTool('revolve'),
              ...(hasMenu ? rareCreationTools : []),
            ])}
            {renderGroup('Modify', [
              createFeatureTool('fillet', { shortcut: 'F' }),
              createFeatureTool('chamfer'),
              createFeatureTool('hollow', { isRare: true, shortcut: 'H' }),
              createFeatureTool('lid', { isRare: true, label: 'Lid' }),
              createFeatureTool('combine', { isRare: true }),
              createFeatureTool('scale', { isRare: true }),
            ])}
            {/* Further than the tools that are more used */}
            {!hasMenu && renderGroup('Details', rareCreationTools)}
            {renderGroup('Assemble', [
              {
                icon: <Icon name="import" />,
                label: 'Insert',
                onClick: () => void insertFiles(),
                title:
                  'Insert STEP, STL or 3MF files in this project. They can be dropped in the window too.',
              },
              createFeatureTool('move', { shortcut: 'M' }),
              createFeatureTool('assemble', { shortcut: 'J' }),
              {
                icon: <Icon name="library" />,
                isRare: true,
                label: 'Library',
                onClick: () => setIsLibraryOpen(true),
                title: 'Library: add screws, bearings and other standard parts',
              },
              createFeatureTool('screw', { isRare: true }),
            ])}
            {renderGroup('Inspect', [
              {
                icon: <Icon name="measure" />,
                isActive: measurement !== undefined,
                label: 'Measure',
                onClick: toggleMeasuring,
                shortcut: 'I',
              },
              {
                icon: <Icon name="section" />,
                isActive: section !== undefined,
                label: 'Section',
                onClick: toggleSection,
                shortcut: 'K',
                title: 'Section: see inside the bodies',
              },
              {
                icon: <Icon name="printCheck" />,
                isActive: printedBodyId !== undefined,
                isRare: true,
                label: 'Print check',
                onClick: togglePrintCheck,
                shortcut: 'P',
                title: 'Print check: see what would go wrong on a 3D printer',
              },
              {
                icon: <Icon name="render" />,
                isRare: true,
                label: 'Render',
                onClick: startRender,
                title: 'Render: make a realistic picture to share',
              },
            ])}
          </>
        )}
      </div>
      {isSketching &&
        renderGroup('Sketch', [
          {
            className: classes.finish,
            icon: faCheck,
            label: 'Finish',
            onClick: confirmDraft,
            shortcut: 'Enter',
            title: 'Finish the sketch',
          },
          {
            icon: faXmark,
            label: 'Cancel',
            onClick: cancelDraft,
            shortcut: 'Esc',
          },
        ])}
      <div className={classes.end}>
        {renderGroup(
          'History',
          [
            {
              disabled: past.length === 0,
              icon: faRotateLeft,
              label: 'Undo',
              onClick: undoLast,
              shortcut: '⌘Z',
            },
            {
              disabled: future.length === 0,
              icon: faRotateRight,
              label: 'Redo',
              onClick: redoLast,
              shortcut: '⌘⇧Z',
            },
          ],
          getEndClass(classes.tight),
        )}
        {renderGroup(
          'File',
          [
            {
              icon: faFile,
              label: 'New',
              onClick: () =>
                leaveDocument(() => {
                  openDocument([]);
                  startFeature('sketch');
                }),
              title: 'New document',
            },
            {
              icon: faFolderOpen,
              label: 'Open',
              onClick: () => void openPickedFile(),
              title: 'Open a project, or a STEP, STL or 3MF file as a new one',
            },
            isSignedIn
              ? {
                  icon: faCubes,
                  label: 'Projects',
                  onClick: () =>
                    useProjectStore.setState({ dialog: { kind: 'projects' } }),
                  title: 'Your projects saved online, and the samples',
                }
              : {
                  icon: faShapes,
                  label: 'Samples',
                  onClick: () => setAreSamplesOpen(true),
                  title: 'Open a sample',
                },
            {
              icon: faFloppyDisk,
              label: 'Save',
              onClick: () => void saveProject(),
              shortcut: '⌘S',
              title: isSignedIn ? 'Save online' : 'Save the project',
            },
            <ExportButton
              className={classes.tool}
              key="export"
              title="Export the visible bodies as STEP, STL or 3MF, or the project"
            >
              <FontAwesomeIcon icon={faDownload} />
              Export
            </ExportButton>,
            // The tools of a sketch need its room
            ...(isSketching && !hasMenu
              ? []
              : [
                  {
                    icon: faCircleInfo,
                    isRare: true,
                    label: 'About',
                    onClick: () => setIsAboutOpen(true),
                    title: 'About, and licenses',
                  },
                ]),
          ],
          getEndClass(classes.optional),
        )}
      </div>
      {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
      {isLibraryOpen && (
        <LibraryDialog onClose={() => setIsLibraryOpen(false)} />
      )}
      {areSamplesOpen && (
        <SamplesDialog onClose={() => setAreSamplesOpen(false)} />
      )}
    </div>
  );
};

async function openPickedFile(): Promise<void> {
  const file = await pickDocument();

  if (file) {
    leaveDocument(() => openFile(file));
  }
}
