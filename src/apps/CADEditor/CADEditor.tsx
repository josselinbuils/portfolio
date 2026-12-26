import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { useState } from 'preact/hooks';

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
  importDocument,
  redoLast,
  selectSketchTool,
  startFeature,
  toggleConstruction,
  toggleMeasuring,
  toggleSection,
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
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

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
            J: ignoreTyping(() => startFeature('assemble')),
            K: ignoreTyping(toggleSection),
            M: ignoreTyping(() => startFeature('move')),
            S: ignoreTyping(() => startFeature('sketch')),
          }),
    },
    active,
  );

  function acceptFiles(event: DragEvent): void {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
      setIsDraggingFiles(true);
    }
  }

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
      <div
        className={classes.cadEditor}
        onDragEnter={acceptFiles}
        onDragOver={acceptFiles}
        onDrop={(event) => {
          const files = [...(event.dataTransfer?.files ?? [])];

          if (files.length > 0) {
            event.preventDefault();
            files.forEach(importDocument);
          }
          setIsDraggingFiles(false);
        }}
      >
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
        {isDraggingFiles && (
          <div
            className={classes.dropZone}
            onDragLeave={() => setIsDraggingFiles(false)}
          >
            Drop STEP or STL files to import them
          </div>
        )}
      </div>
    </Window>
  );
};

export default CADEditor;
