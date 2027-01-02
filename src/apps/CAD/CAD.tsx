import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import cn from 'classnames';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import modalClasses from '@/platform/components/Modal/Modal.module.css';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useFileDrop } from '@/platform/hooks/useFileDrop';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useStoredState } from '@/platform/hooks/useStoredState';

import classes from './CAD.module.css';
import { Browser } from './components/Browser/Browser';
import { FeaturePanel } from './components/FeaturePanel/FeaturePanel';
import { ProjectDialogs } from './components/ProjectDialogs/ProjectDialogs';
import { ProjectTitle } from './components/ProjectTitle/ProjectTitle';
import { RenderDialog } from './components/RenderDialog/RenderDialog';
import { Ribbon } from './components/Ribbon/Ribbon';
import { Timeline } from './components/Timeline/Timeline';
import { Viewport } from './components/Viewport/Viewport';
import { useKernel } from './hooks/useKernel';
import { useSession } from './hooks/useSession';
import {
  cancelDraft,
  confirmDraft,
  deleteSelected,
  escape,
  importFile,
  isProject,
  openFile,
  pickPicture,
  redoLast,
  selectSketchTool,
  startFeature,
  toggleConstruction,
  toggleMeasuring,
  togglePrintCheck,
  toggleSection,
  undoLast,
} from './store/actions';
import { leaveDocument, saveProject } from './store/projectActions';
import { useCADStore } from './store/useCADStore';
import { useProjectStore } from './store/useProjectStore';
import { ignoreTyping } from './utils/ignoreTyping';

const CAD: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const isRendering = useCADStore((state) => state.isRendering);
  const message = useCADStore((state) => state.message);
  const scene = useCADStore((state) => state.scene);
  const isSketching = useCADStore(
    ({ draft }) => draft?.present.type === 'sketch',
  );
  const isSignedIn = useProjectStore((state) => state.isSignedIn);
  const [theme, setTheme] = useStoredState('cad-editor-theme');
  const isLight = theme === 'light';
  const { coverProps, dropProps, isDraggingFiles } = useFileDrop((files) =>
    files.forEach((file) => {
      if (isProject(file)) {
        leaveDocument(() => openFile(file));
      } else {
        void importFile(file);
      }
    }),
  );

  useKernel();
  useSession();

  useKeyMap(
    {
      'Backspace,Delete': ignoreTyping(deleteSelected),
      'CtrlCmd+S': () => void saveProject(),
      'CtrlCmd+Y,CtrlCmd+Shift+Z': redoLast,
      'CtrlCmd+Z': undoLast,
      Enter: ({ target }) =>
        // A focused button or field handles the key itself
        target instanceof HTMLButtonElement ||
        target instanceof HTMLInputElement
          ? false
          : confirmDraft(),
      Escape: escape,
      ...(isSketching
        ? {
            // Even from a field, as they all hold numbers
            C: () => selectSketchTool('circle'),
            D: () => selectSketchTool('size'),
            F: () => selectSketchTool('fillet'),
            I: () => void pickPicture(),
            L: () => selectSketchTool('line'),
            P: () => selectSketchTool('project'),
            R: () => selectSketchTool('rectangle'),
            S: () => selectSketchTool('spline'),
            T: () => selectSketchTool('trim'),
            U: () => selectSketchTool('arc'),
            V: () => selectSketchTool('select'),
            X: toggleConstruction,
          }
        : {
            E: ignoreTyping(() => startFeature('extrude')),
            F: ignoreTyping(() => startFeature('fillet')),
            H: ignoreTyping(() => startFeature('hollow')),
            I: ignoreTyping(toggleMeasuring),
            J: ignoreTyping(() => startFeature('assemble')),
            K: ignoreTyping(toggleSection),
            M: ignoreTyping(() => startFeature('move')),
            P: ignoreTyping(togglePrintCheck),
            S: ignoreTyping(() => startFeature('sketch')),
            V: ignoreTyping(cancelDraft),
          }),
    },
    active,
  );

  return (
    <Window
      active={active}
      className={cn(classes.cadWindow, { [classes.light]: isLight })}
      minHeight={720}
      minWidth={1120}
      ref={windowRef}
      title="CAD"
      titleBarContent={isSignedIn ? <ProjectTitle /> : undefined}
      titleClassName={cn(classes.cadTitleBar, {
        [classes.withProject]: isSignedIn,
      })}
      {...injectedWindowProps}
    >
      <div className={cn(modalClasses.controls, classes.cad)} {...dropProps}>
        <Ribbon />
        <div className={classes.workspace}>
          <Viewport
            active={active}
            onToggleTheme={() => setTheme(isLight ? 'dark' : 'light')}
            theme={isLight ? 'light' : 'dark'}
          />
          <Browser />
          <FeaturePanel active={active} />
          {message && (
            <p className={classes.message} role="alert">
              {message}
              <button
                aria-label="Close"
                onClick={() => useCADStore.setState({ message: undefined })}
                type="button"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </p>
          )}
        </div>
        <Timeline />
        <ProjectDialogs />
        {scene && isRendering && (
          <RenderDialog
            onClose={() => useCADStore.setState({ isRendering: false })}
            scene={scene}
          />
        )}
        {isDraggingFiles && (
          <div className={classes.dropZone} {...coverProps}>
            {isSketching
              ? 'Drop a picture to trace it'
              : 'Drop STEP, STL or 3MF files to insert them, or a project to open it'}
          </div>
        )}
      </div>
    </Window>
  );
};

export default CAD;
