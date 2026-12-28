import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

import { CursorDelayedLoader } from '@/platform/components/CursorDelayedLoader/CursorDelayedLoader';
import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useFileDrop } from '@/platform/hooks/useFileDrop';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { getAppPath } from '@/platform/utils/getAppPath';
import { getDroppedHandle } from '@/platform/utils/getDroppedHandle';
import { getPathTarget } from '@/platform/utils/getPathTarget';
import { isTyping } from '@/platform/utils/isTyping';

import { ChartPanel } from './components/ChartPanel/ChartPanel';
import { FindPanel } from './components/FindPanel/FindPanel';
import { FormulaBar } from './components/FormulaBar/FormulaBar';
import { Grid } from './components/Grid/Grid';
import { ListPanel } from './components/ListPanel/ListPanel';
import { PivotPanel } from './components/PivotPanel/PivotPanel';
import { PrintNotice } from './components/PrintNotice';
import { RulesPanel } from './components/RulesPanel/RulesPanel';
import { SheetTabs } from './components/SheetTabs/SheetTabs';
import { StatusBar } from './components/StatusBar/StatusBar';
import { afterTyping } from './components/Toolbar/helpers/afterTyping';
import { TitleTools } from './components/Toolbar/TitleTools';
import { Toolbar } from './components/Toolbar/Toolbar';
import { focusNextArea } from './helpers/focusNextArea';
import { useFileOpener } from './hooks/useFileOpener';
import { useShownPivot } from './hooks/useShownPivot';
import classes from './Sheet.module.css';
import { SheetDescriptor } from './SheetDescriptor';
import { toggleStyle } from './store/cellActions';
import {
  isDirty,
  openLinkedDocument,
  openLocalFile,
  redoLast,
  save,
  undoLast,
} from './store/documentActions';
import { commitEditing } from './store/editingActions';
import { print } from './store/printActions';
import { useSheetStore } from './store/useSheetStore';
import { setZoom, stepZoom } from './store/zoomActions';

const Sheet: WindowComponent = ({
  active,
  path,
  windowRef,
  ...injectedWindowProps
}) => {
  const { id } = injectedWindowProps;
  const document = useSheetStore(({ history }) => history.present);
  const isBusy = useSheetStore((state) => state.isBusy);
  const message = useSheetStore((state) => state.message);
  const panel = useSheetStore((state) => state.panel);
  const pivot = useShownPivot();
  const mark = useSheetStore(isDirty) ? ' •' : '';
  const [isFinding, setIsFinding] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const gridInputRef = useRef<HTMLTextAreaElement>(null);
  const titleToolsRef = useRef<HTMLDivElement>(null);
  const { fileInput, pickFile } = useFileOpener();
  const { coverProps, dropProps, isDraggingFiles } = useFileDrop(
    ([file], event) =>
      void getDroppedHandle(event).then((handle) =>
        openLocalFile(file, handle),
      ),
  );
  const { file, link, name } = document;
  const target = getPathTarget(path);
  const title = name + mark;

  /** It would open the keyboard of a phone. */
  const focusGrid = useCallback(() => {
    if (!matchMedia('(pointer: coarse)').matches) {
      gridInputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (target && target !== useSheetStore.getState().history.present.link) {
      void openLinkedDocument(target);
    }
  }, [target]);

  useEffect(() => {
    // The address of a document being opened is kept
    if (!useSheetStore.getState().isBusy) {
      windowManager.setPath(id, getAppPath(SheetDescriptor, link));
    }
  }, [file, id, link]);

  useEffect(() => {
    // A field that has just been clicked keeps the focus
    if (
      active &&
      !contentRef.current?.contains(globalThis.document.activeElement)
    ) {
      focusGrid();
    }
  }, [active, focusGrid]);

  // All the windows would show the same document. After the focus, which the window has to be there for.
  useEffect(() => {
    const other = windowManager
      .getWindowInstances()
      .find(
        (instance) =>
          instance.id !== id && instance.appDescriptor === SheetDescriptor,
      );

    if (other) {
      windowManager.closeWindow(id);
      windowManager.showWindow(other.id);
    }
  }, [id]);

  /** Only for the keys typed over the cells, or out of any field with a text. */
  function onCells(action: () => void) {
    return (event: KeyboardEvent) => {
      if (
        isTyping(event) &&
        event.target !== gridInputRef.current &&
        !(event.target as HTMLElement).matches('[type="checkbox"], select')
      ) {
        return false;
      }
      action();
    };
  }

  /** While something is typed in a cell, its field has its own history. */
  function onIdleCells(action: () => void) {
    return (event: KeyboardEvent) =>
      useSheetStore.getState().editing ? false : onCells(action)(event);
  }

  /** The cells take the keys that usually do it, such as Tab. */
  function goToArea(step: -1 | 1) {
    if (contentRef.current && titleToolsRef.current && commitEditing()) {
      focusNextArea(
        [titleToolsRef.current, ...contentRef.current.children],
        step,
      );
    }
  }

  useKeyMap(
    {
      'CtrlCmd+0': () => setZoom(1),
      'CtrlCmd+-': () => stepZoom(-1),
      'CtrlCmd+=,CtrlCmd++,CtrlCmd+Shift++': () => stepZoom(1),
      'CtrlCmd+B': onCells(() => toggleStyle('isBold')),
      'CtrlCmd+F': () => setIsFinding(true),
      'CtrlCmd+I': onCells(() => toggleStyle('isItalic')),
      'CtrlCmd+O': () => {
        if (commitEditing()) {
          pickFile();
        }
      },
      'CtrlCmd+P': afterTyping(() => void print()),
      'CtrlCmd+S': () => {
        if (commitEditing()) {
          void save();
        }
      },
      'CtrlCmd+U': onCells(() => toggleStyle('isUnderlined')),
      'CtrlCmd+Y,CtrlCmd+Shift+Z': onIdleCells(redoLast),
      'CtrlCmd+Z': onIdleCells(undoLast),
      Escape: () => {
        const { editing, printing } = useSheetStore.getState();

        // It leaves the cell first
        if (editing || !printing) {
          return false;
        }
        printing.stop();
      },
      F6: () => goToArea(1),
      'Shift+F6': () => goToArea(-1),
    },
    active,
  );

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={720}
      minWidth={1160}
      ref={windowRef}
      title={title}
      titleBarContent={
        <TitleTools
          areaRef={titleToolsRef}
          isFinding={isFinding}
          onDone={focusGrid}
          onOpen={pickFile}
          onToggleFinding={() => setIsFinding(!isFinding)}
        />
      }
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div className={classes.sheet} ref={contentRef} {...dropProps}>
        <Toolbar onDone={focusGrid} />
        <FormulaBar onDone={focusGrid} />
        <div className={classes.workspace}>
          <Grid inputRef={gridInputRef} onDone={focusGrid} />
          {isFinding && (
            <FindPanel
              onClose={() => {
                setIsFinding(false);
                focusGrid();
              }}
            />
          )}
          {message && (
            <p className={classes.message} role="alert">
              {message}
              <button
                aria-label="Close"
                onClick={() => useSheetStore.setState({ message: undefined })}
                onMouseDown={(event) => event.preventDefault()}
                type="button"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </p>
          )}
          <PrintNotice />
        </div>
        {panel === 'list' && <ListPanel onDone={focusGrid} />}
        {panel === 'rules' && <RulesPanel onDone={focusGrid} />}
        {pivot && <PivotPanel onDone={focusGrid} pivot={pivot} />}
        {panel === 'chart' && <ChartPanel onDone={focusGrid} />}
        <div className={classes.bottomBar}>
          <SheetTabs onDone={focusGrid} />
          <StatusBar onDone={focusGrid} title={title} />
        </div>
        {fileInput}
        {isBusy && <CursorDelayedLoader />}
        {isDraggingFiles && (
          <div className={classes.dropZone} {...coverProps}>
            Drop a spreadsheet to open it
          </div>
        )}
      </div>
    </Window>
  );
};

export default Sheet;
