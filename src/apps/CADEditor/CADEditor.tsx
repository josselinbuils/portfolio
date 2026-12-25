import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

import classes from './CADEditor.module.css';
import { Browser } from './components/Browser/Browser';
import { FeaturePanel } from './components/FeaturePanel/FeaturePanel';
import { Ribbon } from './components/Ribbon/Ribbon';
import { Timeline } from './components/Timeline/Timeline';
import { Viewport } from './components/Viewport/Viewport';
import { useKernel } from './hooks/useKernel';
import {
  confirmDraft,
  deleteSelected,
  escape,
  exportDocument,
  redoLast,
  selectSketchTool,
  startFeature,
  toggleConstruction,
  toggleMeasuring,
  undoLast,
} from './store/actions';
import { useCADStore } from './store/useCADStore';
import { ignoreTyping } from './utils/ignoreTyping';

const CADEditor: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const message = useCADStore((state) => state.message);
  const isSketching = useCADStore(
    ({ draft }) => draft?.present.type === 'sketch',
  );

  useKernel();

  useKeyMap(
    {
      'Backspace,Delete': ignoreTyping(deleteSelected),
      'CtrlCmd+S': () => exportDocument('step'),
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
            L: () => selectSketchTool('line'),
            P: () => selectSketchTool('polyline'),
            R: () => selectSketchTool('rectangle'),
            T: () => selectSketchTool('trim'),
            U: () => selectSketchTool('arc'),
            V: () => selectSketchTool('select'),
            X: toggleConstruction,
          }
        : {
            E: ignoreTyping(() => startFeature('extrude')),
            F: ignoreTyping(() => startFeature('fillet')),
            I: ignoreTyping(toggleMeasuring),
            M: ignoreTyping(() => startFeature('move')),
            S: ignoreTyping(() => startFeature('sketch')),
          }),
    },
    active,
  );

  return (
    <Window
      active={active}
      className={classes.cadEditorWindow}
      minHeight={720}
      minWidth={1120}
      ref={windowRef}
      title="CADEditor"
      titleClassName={classes.cadEditorTitleBar}
      {...injectedWindowProps}
    >
      <div className={classes.cadEditor}>
        <Ribbon />
        <div className={classes.workspace}>
          <Viewport active={active} />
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
      </div>
    </Window>
  );
};

export default CADEditor;
