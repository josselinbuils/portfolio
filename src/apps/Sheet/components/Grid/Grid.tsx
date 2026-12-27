import { type FunctionComponent, type RefObject } from 'preact';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'preact/hooks';

import { useZoomGestures } from '@/apps/shared/hooks/useZoomGestures';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { COLUMNS_MAX, getAddress, ROWS_MAX } from '../../formulas/addresses';
import { createSheetMenu } from '../../helpers/createSheetMenu';
import { getCellMenuItems } from '../../helpers/getCellMenuItems';
import { getObjectMenuItems } from '../../helpers/getObjectMenuItems';
import { fillDownToNeighbours } from '../../store/cellActions';
import { copySelection, paste } from '../../store/clipboardActions';
import { getActiveSheet, getSelection } from '../../store/documentActions';
import { setEditing, startEditing } from '../../store/editingActions';
import { getDisplay } from '../../store/getDisplay';
import {
  getSelectedObject,
  openObject,
  selectObject,
} from '../../store/objectActions';
import { type SheetState, useSheetStore } from '../../store/useSheetStore';
import { getStyleIndex, getUsedRange } from '../../store/utils/cells';
import {
  createRange,
  findMerge,
  isWholeColumns,
  isWholeRows,
} from '../../store/utils/ranges';
import {
  getFontFamily,
  getFontSize,
  getLineHeight,
} from '../../store/utils/text';
import { getZoom, setZoom } from '../../store/zoomActions';
import { type Position, type SheetObject } from '../../types/Workbook';
import { FormulaField } from '../FormulaField/FormulaField';
import { CellNote } from './components/CellNote';
import classes from './Grid.module.css';
import { getButtonRect } from './helpers/buttons';
import { type Drag, drawGrid } from './helpers/drawGrid';
import { getHit } from './helpers/getHit';
import { getZoomedScroll } from './helpers/getZoomedScroll';
import { handleGridKey } from './helpers/handleGridKey';
import { handleObjectKey } from './helpers/handleObjectKey';
import { getObjectHit } from './helpers/objectHandles';
import { RecalculationEffect } from './helpers/RecalculationEffect';
import {
  createView,
  getObjectRect,
  getRangeRect,
  getScrollTo,
  type GridView,
  HEADER_HEIGHT,
} from './helpers/view';
import { useCellPopup } from './hooks/useCellPopup';
import { useGridPointer } from './hooks/useGridPointer';

export type GridProps = {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onDone: () => void;
};

/** Empty cells that can be scrolled to after the last filled ones. */
const EXTRA_COLUMNS = 8;
const EXTRA_ROWS = 40;

export const Grid: FunctionComponent<GridProps> = ({ inputRef, onDone }) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag>({});
  const editorRef = useRef<HTMLDivElement>(null);
  const effectRef = useRef<RecalculationEffect>(null);
  /** Lines that can be scrolled to. */
  const extentRef = useRef({ columns: 0, rows: 0 });
  const frameRef = useRef(0);
  const handleRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const shownSheetIdRef = useRef<string>(undefined);
  /** As it was last drawn. */
  const viewRef = useRef<GridView>(undefined);
  /** Point of the page around which a gesture zooms. */
  const zoomPointRef = useRef<{ x: number; y: number }>(undefined);
  const { menuElement, showMenu } = useMenu();
  const { button, openPopup, popup } = useCellPopup(
    buttonRef,
    inputRef,
    onDone,
  );
  const editing = useSheetStore((state) => state.editing);
  const file = useSheetStore((state) => state.history.present.file);
  // The sheets of two files can have the same id
  const scrolls = useMemo(
    () => new Map<string, { left: number; top: number }>(),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [file],
  );
  const selection = useSheetStore(getSelection);
  const objectSelection = useSheetStore((state) => state.selectedObject);
  const selectedObject = useSheetStore(getSelectedObject);
  const sheet = useSheetStore(getActiveSheet);
  const workbook = useSheetStore((state) => state.history.present.workbook);
  const { active, focus, ranges } = selection;
  const isEditingHere = editing?.sheetId === sheet.id;
  const editedPosition = editing?.position ?? active;
  const style = workbook.styles[getStyleIndex(sheet, editedPosition)];
  const pickFocus = editing?.pick?.focus;
  const activeText = getDisplay(workbook, sheet, active).text;
  // Some browsers only copy when a text is selected
  const idleText = activeText || ' ';

  const getView = useCallback((): GridView => {
    const state = useSheetStore.getState();
    const {
      clientHeight: height,
      clientWidth: width,
      scrollLeft,
      scrollTop,
    } = scrollerRef.current!;

    return createView(
      state.history.present.workbook,
      getActiveSheet(state),
      { height, scrollLeft, scrollTop, width },
      getZoom(state),
      window.devicePixelRatio,
    );
  }, []);

  const scrollTo = useCallback(
    ({ zoom }: GridView, { left, top }: { left: number; top: number }) => {
      scrollerRef.current?.scrollTo({
        behavior: 'instant',
        left: left * zoom,
        top: top * zoom,
      });
    },
    [],
  );

  /** Leaves room after a cell, and never removes any so that the scroll bars are steady. */
  const extendTo = useCallback(
    ({ columns, rows, zoom }: GridView, { column, row }: Position) => {
      const extent = extentRef.current;

      extent.columns = Math.min(
        Math.max(extent.columns, column + EXTRA_COLUMNS),
        COLUMNS_MAX,
      );
      extent.rows = Math.min(Math.max(extent.rows, row + EXTRA_ROWS), ROWS_MAX);
      if (contentRef.current) {
        const { style: contentStyle } = contentRef.current;

        contentStyle.height = `${(HEADER_HEIGHT + rows.getOffset(extent.rows)) * zoom}px`;
        contentStyle.width = `${(80 + columns.getOffset(extent.columns)) * zoom}px`;
      }
    },
    [],
  );

  /** Scrolls to the same place when the zoom has changed since the last drawing. */
  const followZoom = useCallback(
    (state: SheetState): GridView => {
      const lastView = viewRef.current;
      let view = getView();

      if (
        lastView?.sheet.id === view.sheet.id &&
        lastView.pixel !== view.pixel
      ) {
        const { scrollLeft, scrollTop } = scrollerRef.current!;
        const scroll = getZoomedScroll(
          {
            ...lastView,
            scrollLeft: scrollLeft / lastView.zoom,
            scrollTop: scrollTop / lastView.zoom,
          },
          view,
          getSelection(state).active,
          zoomPointRef.current,
        );

        extendTo(view, {
          column: view.columns.getIndex(scroll.left + view.width),
          row: view.rows.getIndex(scroll.top + view.height),
        });
        scrollTo(view, scroll);
        view = getView();
      }
      viewRef.current = view;
      zoomPointRef.current = undefined;

      return view;
    },
    [extendTo, getView, scrollTo],
  );

  const draw = useCallback(
    (drawAgain: () => void): void => {
      const state = useSheetStore.getState();
      const canvas = canvasRef.current;

      if (!canvas || !scrollerRef.current?.clientWidth) {
        return;
      }
      const view = followZoom(state);
      const { columns, height, rows, scrollLeft, scrollTop, width, zoom } =
        view;

      canvas.parentElement?.style.setProperty('--sheet-zoom', String(zoom));
      extendTo(view, {
        column: columns.getIndex(scrollLeft + width),
        row: rows.getIndex(scrollTop + height),
      });
      effectRef.current ??= new RecalculationEffect();
      const isMoving = effectRef.current.follow(view);

      drawGrid(
        canvas,
        view,
        state,
        dragRef.current,
        effectRef.current,
        drawAgain,
      );
      placeOverlays(view);

      if (isMoving) {
        drawAgain();
      }

      function placeOverlays(currentView: GridView) {
        const { active: activeCell, ranges: selectedRanges } =
          getSelection(state);
        const position = state.editing?.position ?? activeCell;
        const { merges } = currentView.sheet;
        const cellRect = getRangeRect(
          currentView,
          findMerge(merges, position) ?? createRange(position),
        );
        const isCovered =
          (position.column >= currentView.frozen.columns &&
            cellRect.x + cellRect.width <= currentView.frozenRight) ||
          (position.row >= currentView.frozen.rows &&
            cellRect.y + cellRect.height <= currentView.frozenBottom);

        if (editorRef.current) {
          const { style: editorStyle } = editorRef.current;

          editorStyle.left = `${cellRect.x - 2}px`;
          editorStyle.top = `${cellRect.y - 2}px`;
          editorStyle.minHeight = `${cellRect.height + 3}px`;
          editorStyle.minWidth = `${cellRect.width + 3}px`;
          editorStyle.maxWidth = `${Math.max(width - cellRect.x, cellRect.width + 3)}px`;
        }
        if (buttonRef.current) {
          const { style: buttonStyle } = buttonRef.current;
          const buttonRect = getButtonRect(cellRect);

          buttonStyle.height = `${buttonRect.height}px`;
          buttonStyle.left = `${buttonRect.x}px`;
          buttonStyle.top = `${buttonRect.y}px`;
          // Its popup stays beside it
          buttonStyle.visibility = isCovered ? 'hidden' : '';
          buttonStyle.width = `${buttonRect.width}px`;
        }
        if (noteRef.current) {
          const noteWidth = noteRef.current.offsetWidth / zoom;
          const isAtRight = cellRect.x + cellRect.width + noteWidth < width;

          noteRef.current.hidden = isCovered;
          noteRef.current.style.left = `${
            isAtRight
              ? cellRect.x + cellRect.width + 4
              : Math.max(width - noteWidth - 4, 0)
          }px`;
          noteRef.current.style.top = `${isAtRight ? cellRect.y : cellRect.y + cellRect.height + 4}px`;
        }
        if (handleRef.current) {
          const range = selectedRanges[selectedRanges.length - 1];
          const rect = getRangeRect(currentView, {
            ...range,
            left: range.right,
            top: range.bottom,
          });
          const x = rect.x + rect.width - 1;
          const y = rect.y + rect.height - 1;

          handleRef.current.hidden =
            state.editing !== undefined ||
            getSelectedObject(state) !== undefined ||
            getObjectHit(currentView, { x, y }, undefined, false) !==
              undefined ||
            selectedRanges.length > 1 ||
            isWholeColumns(range) ||
            isWholeRows(range) ||
            (range.right >= currentView.frozen.columns &&
              x < currentView.frozenRight) ||
            (range.bottom >= currentView.frozen.rows &&
              y < currentView.frozenBottom);
          handleRef.current.style.left = `${x}px`;
          handleRef.current.style.top = `${y}px`;
        }
      }
    },
    [extendTo, followZoom],
  );

  const requestDraw = useCallback(
    function request() {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => draw(request));
    },
    [draw],
  );

  const {
    handleClick,
    handleDoubleClick,
    handleFillStart,
    handlePointerDown,
    handlePointerMove,
    handleTouchStart,
  } = useGridPointer({
    dragRef,
    focusInput: () => inputRef.current?.focus({ preventScroll: true }),
    getView,
    onObjectTap: ({ clientX, clientY }, object) => {
      if (object.kind === 'chart') {
        openObject(object);
      } else {
        showObjectMenu(object, clientX, clientY);
      }
    },
    openPopup,
    requestDraw,
    scrollBy: (x, y) => {
      const { zoom } = getView();

      scrollerRef.current?.scrollBy(x * zoom, y * zoom);
    },
  });

  useZoomGestures(scrollerRef, {
    getScale: () => getZoom(useSheetStore.getState()),
    setScale: (zoom, { x, y }) => {
      const { left, top } = canvasRef.current!.getBoundingClientRect();

      zoomPointRef.current = { x: x - left, y: y - top };
      setZoom(zoom);
    },
  });

  useEffect(() => {
    const observer = new ResizeObserver(requestDraw);

    observer.observe(scrollerRef.current!);
    // The replacement of the fonts that are missing
    document.fonts.addEventListener('loadingdone', requestDraw);
    const unsubscribe = useSheetStore.subscribe(requestDraw);

    return () => {
      cancelAnimationFrame(frameRef.current);
      document.fonts.removeEventListener('loadingdone', requestDraw);
      observer.disconnect();
      unsubscribe();
    };
  }, [requestDraw]);

  // Each sheet keeps its own scroll position
  useLayoutEffect(() => {
    const view = getView();
    const { bottom, right } = getUsedRange(view.sheet);
    const scroll = scrolls.get(sheet.id);

    extentRef.current = { columns: 0, rows: 0 };
    extendTo(view, { column: right, row: bottom });

    if (scroll) {
      extendTo(view, {
        column: view.columns.getIndex(scroll.left + view.width),
        row: view.rows.getIndex(scroll.top + view.height),
      });
    }
    scrollTo(view, scroll ?? { left: 0, top: 0 });
    requestDraw();
  }, [extendTo, getView, requestDraw, scrolls, scrollTo, sheet.id]);

  // What is typed replaces it
  useLayoutEffect(() => {
    if (!editing && document.activeElement === inputRef.current) {
      inputRef.current?.select();
    }
  }, [active, editing, idleText, inputRef]);

  // Shows the cell that has just been selected or picked
  useLayoutEffect(() => {
    const isSameSheet = shownSheetIdRef.current === sheet.id;
    const target = pickFocus ?? focus;
    const range = ranges[ranges.length - 1];

    shownSheetIdRef.current = sheet.id;

    if (!isSameSheet || dragRef.current.fill) {
      return;
    }
    const view = getView();
    extendTo(view, target);
    const { left, top } = getScrollTo(view, target);

    scrollTo(view, {
      left: isWholeRows(range) && !pickFocus ? view.scrollLeft : left,
      top: isWholeColumns(range) && !pickFocus ? view.scrollTop : top,
    });
  }, [extendTo, focus, getView, pickFocus, ranges, scrollTo, sheet.id]);

  // Shows the chart that has just been added or selected with the keyboard
  useLayoutEffect(() => {
    const view = getView();
    const object = getSelectedObject(useSheetStore.getState());

    if (!objectSelection?.mustShow || !object) {
      return;
    }
    const { height, width, x, y } = getObjectRect(view, object);
    const start = {
      column: view.columns.getIndex(x),
      row: view.rows.getIndex(y),
    };
    const end = {
      column: view.columns.getIndex(x + width),
      row: view.rows.getIndex(y + height),
    };

    extendTo(view, end);

    for (const position of [end, start]) {
      scrollTo(getView(), getScrollTo(getView(), position));
    }
  }, [extendTo, getView, objectSelection, scrollTo]);

  function showObjectMenu(object: SheetObject, x: number, y: number) {
    showMenu(createSheetMenu(getObjectMenuItems(object), { x, y }));
  }

  function handleIdleKeyDown(event: KeyboardEvent) {
    const view = getView();
    const { columns, frozen, height, rows, scrollLeft, scrollTop, width } =
      view;

    if (handleObjectKey(event, view)) {
      return;
    }
    if (event.altKey && event.key === 'ArrowDown') {
      event.preventDefault();
      buttonRef.current?.click();
      return;
    }
    if (
      handleGridKey(event, {
        columns: Math.max(
          columns.getIndex(scrollLeft + width) -
            columns.getIndex(scrollLeft) -
            frozen.columns -
            1,
          1,
        ),
        rows: Math.max(
          rows.getIndex(scrollTop + height - HEADER_HEIGHT) -
            rows.getIndex(scrollTop) -
            frozen.rows -
            1,
          1,
        ),
      })
    ) {
      event.preventDefault();
    }
  }

  function handleContextMenu(event: MouseEvent) {
    const { clientX, clientY } = event;
    const { left, top } = canvasRef.current!.getBoundingClientRect();
    const view = getView();
    const point = {
      x: (clientX - left) / view.zoom,
      y: (clientY - top) / view.zoom,
    };
    const { area } = getHit(view, point.x, point.y);
    const items = getCellMenuItems(area === 'corner' ? 'all' : area);
    const objectHit = getObjectHit(view, point, selectedObject, false);

    event.preventDefault();

    if (objectHit) {
      selectObject(objectHit.object.id);
      showObjectMenu(objectHit.object, clientX, clientY);
      return;
    }
    showMenu(
      createSheetMenu(
        items.map(({ onClick, title }) => ({
          onClick: () => {
            // Closing the menu would lose the keyboard
            onDone();
            onClick();
          },
          title,
        })),
        { x: clientX, y: clientY },
      ),
    );
  }

  function handleCopy(event: ClipboardEvent, isCut: boolean) {
    const content = !editing && !selectedObject && copySelection(isCut);

    if (content) {
      event.preventDefault();
      event.clipboardData?.setData('text/plain', content.text);

      if (content.html) {
        event.clipboardData?.setData('text/html', content.html);
      }
    }
  }

  function handlePaste(event: ClipboardEvent) {
    const { clipboardData } = event;

    if (!editing && clipboardData) {
      event.preventDefault();
      paste({
        html: clipboardData.getData('text/html'),
        text: clipboardData.getData('text/plain'),
      });
    }
  }

  return (
    <div
      className={classes.scroller}
      onScroll={() => {
        const { scrollLeft: left, scrollTop: top } = getView();

        scrolls.set(sheet.id, { left, top });
        requestDraw();
      }}
      ref={scrollerRef}
    >
      <div className={classes.content} ref={contentRef}>
        <div
          className={classes.view}
          onCopy={(event) => handleCopy(event, false)}
          onCut={(event) => handleCopy(event, true)}
          onPaste={handlePaste}
        >
          <canvas
            aria-hidden
            className={classes.canvas}
            onClick={handleClick}
            onContextMenu={handleContextMenu}
            onDblClick={handleDoubleClick}
            // The keyboard stays in the field
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onTouchStart={handleTouchStart}
            ref={canvasRef}
          />
          <div className={classes.overlay}>
            <div
              className={classes.editor}
              data-editing={editing !== undefined && isEditingHere}
              ref={editorRef}
              style={{
                background: style.fill,
                color: style.color,
                fontFamily: getFontFamily(style),
                fontSize: getFontSize(style),
                fontStyle: style.isItalic ? 'italic' : undefined,
                fontWeight: style.isBold ? 'bold' : undefined,
                lineHeight: `${getLineHeight(style)}px`,
              }}
            >
              <FormulaField
                className={classes.field}
                inputRef={inputRef}
                label={`Cell ${getAddress(editedPosition)}`}
                onDone={onDone}
                onFocus={() => {
                  if (!editing) {
                    inputRef.current?.select();
                  }
                }}
                onIdleKeyDown={handleIdleKeyDown}
                onType={(text) =>
                  editing ? setEditing({ text }) : startEditing(text)
                }
                text={editing?.text ?? idleText}
              />
            </div>
            {!editing && (
              <>
                <CellNote noteRef={noteRef} position={active} sheet={sheet} />
                <div
                  aria-hidden
                  className={classes.handle}
                  onDblClick={fillDownToNeighbours}
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerDown={(event) =>
                    handleFillStart(event, canvasRef.current!)
                  }
                  ref={handleRef}
                />
                {button}
              </>
            )}
          </div>
          <p aria-live="polite" className={classes.announcement}>
            {selectedObject
              ? `${selectedObject.kind === 'chart' ? 'Chart' : 'Picture'} selected`
              : `${getAddress(active)} ${activeText}`}
          </p>
        </div>
      </div>
      {menuElement}
      {popup}
    </div>
  );
};
