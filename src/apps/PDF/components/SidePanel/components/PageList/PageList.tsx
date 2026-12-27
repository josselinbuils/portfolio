import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useElementSize } from '@/platform/hooks/useElementSize';

import { extractPages } from '../../../../store/fileActions';
import {
  deletePages,
  duplicatePages,
  insertBlankPage,
  insertPickedFile,
  movePages,
  rotatePages,
} from '../../../../store/pageActions';
import { usePDFApp, usePDFState } from '../../../../store/PDFApp';
import { setGesture } from '../../../../store/toolActions';
import { goToPage } from '../../../../store/viewActions';
import { type PageId, type PageInfo } from '../../../../types/Page';
import { createStack, findItem, type Stack } from '../../../../utils/stack';
import { type AppMenuItem, useAppMenu } from '../../../AppMenu/useAppMenu';
import { ToolButton } from '../../../ToolButton';
import { type SidePanelProps } from '../../SidePanel';
import classes from './PageList.module.css';
import { Thumbnail } from './Thumbnail';

const DRAG_DISTANCE = 5;
const GAP = 4;
/** Between the picture and the sides of its item. */
const ITEM_PADDING = 9;
/** With the space around it. */
const LABEL_HEIGHT = 28;
const MENU_WIDTH = 200;
const OVERSCAN = 2;
const SCROLL_MARGIN = 30;
/** What the pictures leave of the width of the panel. */
const SIDES_WIDTH = 52;

export type PageListProps = SidePanelProps & {
  /** The one of the panel, in pixels. */
  width: number;
};

export const PageList: FunctionComponent<PageListProps> = ({
  coverProps,
  dropIndex,
  isDraggingFiles,
  onDropIndexChange,
  width,
}) => {
  const app = usePDFApp();
  const currentIndex = usePDFState((state) => state.currentIndex);
  const pages = usePDFState((state) => state.pages);
  const listRef = useRef<HTMLDivElement>(null);
  const [, listHeight] = useElementSize(listRef);
  const [scrollTop, setScrollTop] = useState(0);
  /** With the keys or the mouse. Otherwise it is the current one. */
  const [chosenIds, setChosenIds] = useState<PageId[]>([]);
  const [anchorIndex, setAnchorIndex] = useState(0);
  /** Place where the pages that are dragged would go. */
  const [moveIndex, setMoveIndex] = useState<number>();
  const pressRef = useRef<{
    index: number;
    isCanceled: boolean;
    isDragging: boolean;
    y: number;
  }>(undefined);
  const isEditing = usePDFState(({ tool }) => tool !== 'read');
  const { menuElement, showItems } = useAppMenu();
  const thumbnailWidth = width - SIDES_WIDTH;
  const shownWidthRef = useRef(thumbnailWidth);
  const stack = useMemo(
    () => getStack(pages, thumbnailWidth),
    [pages, thumbnailWidth],
  );
  const currentId = pages.at(currentIndex)?.id;
  const keptIds = chosenIds.filter((pageId) =>
    pages.some(({ id }) => id === pageId),
  );
  const selectedIds =
    keptIds.length > 0 || currentId === undefined ? keptIds : [currentId];
  const selectedIndexes = pages.flatMap(({ id }, index) =>
    selectedIds.includes(id) ? [index] : [],
  );
  const firstIndex = selectedIndexes.at(0) ?? 0;
  const lastIndex = selectedIndexes.at(-1) ?? 0;
  const first = Math.max(findItem(stack, scrollTop) - OVERSCAN, 0);
  const last = findItem(stack, scrollTop + listHeight) + OVERSCAN;
  const insertionIndex = isDraggingFiles ? dropIndex : moveIndex;

  const keepPlaceRef = useDynamicRef(keepPlace);
  const revealCurrentRef = useDynamicRef(revealCurrent);

  useLayoutEffect(() => keepPlaceRef.current(), [keepPlaceRef, thumbnailWidth]);

  useEffect(
    () => revealCurrentRef.current(),
    [currentIndex, listHeight, pages, revealCurrentRef],
  );

  /** What is looked at stays on screen when the width changes, the current page first. */
  function keepPlace(): void {
    const list = listRef.current;
    const shownStack = getStack(pages, shownWidthRef.current);
    // The start of the list stays there
    const anchor = Math.min(listHeight / 2, scrollTop);
    const y = scrollTop + anchor;
    const index = findItem(shownStack, y);
    const ratio = stack.heights[index] / shownStack.heights[index];
    const currentMiddle =
      shownStack.tops[currentIndex] + shownStack.heights[currentIndex] / 2;

    shownWidthRef.current = thumbnailWidth;

    if (list) {
      list.scrollTop =
        stack.tops[index] + (y - shownStack.tops[index]) * ratio - anchor;

      if (currentMiddle > scrollTop && currentMiddle < scrollTop + listHeight) {
        revealCurrent();
      }
      setScrollTop(list.scrollTop);
    }
  }

  /** Scrolls as little as possible, also when the page is taller than the list. */
  function revealCurrent(): void {
    const list = listRef.current;
    const top = stack.tops.at(currentIndex);

    if (list && top !== undefined && !pressRef.current) {
      const start = top - GAP;
      const end = top + stack.heights[currentIndex] + GAP - list.clientHeight;

      list.scrollTop = Math.min(
        Math.max(list.scrollTop, Math.min(start, end)),
        Math.max(start, end),
      );
    }
  }

  function choose(index: number, event: KeyboardEvent | MouseEvent): void {
    const { id } = pages[index];

    if (event.shiftKey) {
      setChosenIds(
        pages
          .slice(Math.min(anchorIndex, index), Math.max(anchorIndex, index) + 1)
          .map((page) => page.id),
      );
      goToPage(app, index + 1);
    } else if (event.ctrlKey || event.metaKey) {
      setChosenIds(
        selectedIds.includes(id)
          ? selectedIds.filter((selectedId) => selectedId !== id)
          : [...selectedIds, id],
      );
      setAnchorIndex(index);
    } else {
      setChosenIds([]);
      setAnchorIndex(index);
      goToPage(app, index + 1);
    }
  }

  /** The place between two pages that is the nearest. */
  function getPlace(clientY: number): number {
    const list = listRef.current;

    if (!list) {
      return 0;
    }
    const y = clientY - list.getBoundingClientRect().top + list.scrollTop;
    const index = findItem(stack, y);

    return y > stack.tops[index] + stack.heights[index] / 2 ? index + 1 : index;
  }

  function moveSelected(step: number): void {
    const index = step < 0 ? firstIndex - 1 : lastIndex + 2;

    if (index >= 0 && index <= pages.length) {
      void movePages(app, selectedIds, index);
    }
  }

  /** Those that also have a button. */
  function getButtonItems(): AppMenuItem[] {
    return [
      {
        label: 'Turn to the left',
        onClick: () => void rotatePages(app, selectedIds, -1),
      },
      {
        label: 'Turn to the right',
        onClick: () => void rotatePages(app, selectedIds, 1),
      },
      ...(selectedIds.length < pages.length
        ? [
            {
              label:
                selectedIds.length > 1 ? 'Delete the pages' : 'Delete the page',
              onClick: () => void deletePages(app, selectedIds),
            },
          ]
        : []),
    ];
  }

  function getOtherItems(): AppMenuItem[] {
    return [
      {
        label: 'Duplicate',
        onClick: () => void duplicatePages(app, selectedIds),
      },
      {
        label: 'Extract to a new file',
        onClick: () => void extractPages(app, selectedIds),
      },
      { label: 'Move up', onClick: () => moveSelected(-1) },
      { label: 'Move down', onClick: () => moveSelected(1) },
      {
        isApart: true,
        label: 'Insert a blank page',
        onClick: () => void insertBlankPage(app, lastIndex + 1),
      },
      {
        label: 'Insert a PDF…',
        onClick: () => void insertPickedFile(app, lastIndex + 1),
      },
      {
        isApart: true,
        label: 'Select all the pages',
        onClick: () => setChosenIds(pages.map(({ id }) => id)),
      },
    ];
  }

  function handleKeyDown(event: KeyboardEvent): void {
    const steps: Record<string, number | undefined> = {
      ArrowDown: 1,
      ArrowUp: -1,
      End: pages.length,
      Home: -pages.length,
    };
    const step = steps[event.key];

    if (step !== undefined && event.altKey) {
      if (isEditing) {
        moveSelected(step);
      }
    } else if (step !== undefined) {
      choose(
        Math.min(Math.max(currentIndex + step, 0), pages.length - 1),
        event,
      );
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (isEditing) {
        void deletePages(app, selectedIds);
      }
    } else if (event.key === 'a' && (event.ctrlKey || event.metaKey)) {
      setChosenIds(pages.map(({ id }) => id));
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  function handlePointerMove(event: PointerEvent): void {
    const list = listRef.current;
    const press = pressRef.current;

    if (!list || !press || !isEditing || event.pointerType === 'touch') {
      return;
    }
    if (event.buttons === 0) {
      pressRef.current = undefined;
      return;
    }
    if (!press.isDragging) {
      if (Math.abs(event.clientY - press.y) < DRAG_DISTANCE) {
        return;
      }
      press.isDragging = true;
      setGesture(app, () => {
        press.isCanceled = true;
        setMoveIndex(undefined);
      });
      list.setPointerCapture(event.pointerId);

      if (!selectedIds.includes(pages[press.index].id)) {
        choose(press.index, event);
      }
    }
    if (press.isCanceled) {
      return;
    }
    const { bottom, top } = list.getBoundingClientRect();

    if (event.clientY < top + SCROLL_MARGIN) {
      list.scrollBy(0, -SCROLL_MARGIN / 2);
    } else if (event.clientY > bottom - SCROLL_MARGIN) {
      list.scrollBy(0, SCROLL_MARGIN / 2);
    }
    setMoveIndex(getPlace(event.clientY));
  }

  return (
    <>
      <div
        aria-activedescendant={`${app.htmlId}-thumbnail-${currentIndex}`}
        aria-label="Pages"
        aria-multiselectable
        className={classes.pageList}
        onKeyDown={handleKeyDown}
        onLostPointerCapture={() => {
          if (moveIndex !== undefined) {
            void movePages(app, selectedIds, moveIndex);
          }
          setGesture(app);
          pressRef.current = undefined;
          setMoveIndex(undefined);
        }}
        onPointerMove={handlePointerMove}
        onScroll={({ currentTarget }) => setScrollTop(currentTarget.scrollTop)}
        ref={listRef}
        role="listbox"
        tabIndex={0}
      >
        <div className={classes.content} style={{ height: stack.height }}>
          {pages.slice(first, last + 1).map((page, offset) => {
            const index = first + offset;

            return (
              // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- The list has the keys
              <div
                aria-label={`Page ${index + 1}`}
                aria-selected={selectedIds.includes(page.id)}
                className={cn(classes.item, {
                  [classes.current]: index === currentIndex,
                })}
                id={`${app.htmlId}-thumbnail-${index}`}
                key={page.id}
                onClick={(event) => {
                  if (!pressRef.current?.isDragging) {
                    choose(index, event);
                  }
                  pressRef.current = undefined;
                }}
                onContextMenu={(event) => {
                  event.preventDefault();

                  if (!selectedIds.includes(page.id)) {
                    choose(index, event);
                  }
                  const [duplicate, ...otherItems] = getOtherItems();

                  showItems(
                    [
                      ...getButtonItems(),
                      { ...duplicate, isApart: true },
                      ...otherItems,
                    ],
                    { width: MENU_WIDTH, x: event.clientX, y: event.clientY },
                  );
                }}
                onPointerDown={({ button, clientY }) => {
                  pressRef.current =
                    button === 0
                      ? {
                          index,
                          isCanceled: false,
                          isDragging: false,
                          y: clientY,
                        }
                      : undefined;
                }}
                role="option"
                style={{
                  height: stack.heights[index],
                  top: stack.tops[index],
                  width: thumbnailWidth + 2 * ITEM_PADDING,
                }}
                tabIndex={-1}
              >
                <Thumbnail page={page} width={thumbnailWidth} />
                <span className={classes.number}>{index + 1}</span>
              </div>
            );
          })}
          {insertionIndex !== undefined && (
            <div
              className={classes.insertion}
              style={{
                top: (stack.tops.at(insertionIndex) ?? stack.height) - GAP / 2,
              }}
            />
          )}
        </div>
      </div>
      {isDraggingFiles && (
        <div
          className={classes.cover}
          {...coverProps}
          onDragLeave={(event) => {
            onDropIndexChange(undefined);
            coverProps.onDragLeave?.(event);
          }}
          onDragOver={({ clientY }) => onDropIndexChange(getPlace(clientY))}
        />
      )}
      {isEditing && (
        <div aria-label="Pages" className={classes.actions} role="toolbar">
          <ToolButton
            icon="turnLeft"
            label="Turn to the left"
            onClick={() => void rotatePages(app, selectedIds, -1)}
          />
          <ToolButton
            icon="turnRight"
            label="Turn to the right"
            onClick={() => void rotatePages(app, selectedIds, 1)}
          />
          <ToolButton
            disabled={selectedIds.length === pages.length}
            icon="trash"
            label={
              selectedIds.length > 1 ? 'Delete the pages' : 'Delete the page'
            }
            onClick={() => void deletePages(app, selectedIds)}
          />
          <ToolButton
            aria-haspopup="menu"
            icon="more"
            label="Duplicate, extract, insert"
            onClick={({ currentTarget, detail }) => {
              const { left, top } = currentTarget.getBoundingClientRect();

              showItems(getOtherItems(), {
                isFromKeyboard: detail === 0,
                width: MENU_WIDTH,
                x: left,
                y: top,
              });
            }}
          />
        </div>
      )}
      {menuElement}
    </>
  );
};

function getStack(pages: PageInfo[], thumbnailWidth: number): Stack {
  return createStack(
    pages.map(
      ({ height, width }) =>
        Math.round((height / width) * thumbnailWidth) +
        ITEM_PADDING +
        LABEL_HEIGHT,
    ),
    GAP,
  );
}
