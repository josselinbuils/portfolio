import { faEllipsis } from '@fortawesome/free-solid-svg-icons/faEllipsis';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faTrashCan } from '@fortawesome/free-solid-svg-icons/faTrashCan';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

import { createMenu, separate } from '@/platform/components/Menu/createMenu';
import {
  type MenuItemDescriptor,
  useMenu,
} from '@/platform/components/Menu/useMenu';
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
import { type PageId } from '../../../../types/Page';
import { createStack, findItem } from '../../../../utils/stack';
import { ToolButton } from '../../../ToolButton';
import { type SidePanelProps } from '../../SidePanel';
import classes from './PageList.module.css';
import { Thumbnail } from './Thumbnail';

const DRAG_DISTANCE = 5;
const GAP = 10;
const LABEL_HEIGHT = 18;
const OVERSCAN = 2;
const SCROLL_MARGIN = 30;
const THUMBNAIL_WIDTH = 110;

export const PageList: FunctionComponent<SidePanelProps> = ({
  coverProps,
  dropIndex,
  isDraggingFiles,
  onDropIndexChange,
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
  const { menuElement, showMenu } = useMenu();
  const stack = useMemo(
    () =>
      createStack(
        pages.map(
          ({ height, width }) =>
            Math.round((height / width) * THUMBNAIL_WIDTH) + LABEL_HEIGHT,
        ),
        GAP,
      ),
    [pages],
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

  useEffect(() => {
    const list = listRef.current;
    const top = stack.tops.at(currentIndex);

    if (list && top !== undefined && !pressRef.current) {
      const bottom = top + stack.heights[currentIndex];

      if (top < list.scrollTop) {
        list.scrollTop = top - GAP;
      } else if (bottom > list.scrollTop + list.clientHeight) {
        list.scrollTop = bottom + GAP - list.clientHeight;
      }
    }
  }, [currentIndex, listHeight, stack]);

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

  function getMenuItems(): MenuItemDescriptor[] {
    return [
      {
        onClick: () => void duplicatePages(app, selectedIds),
        title: 'Duplicate',
      },
      {
        onClick: () => void extractPages(app, selectedIds),
        title: 'Extract to a new file',
      },
      { onClick: () => moveSelected(-1), title: 'Move up' },
      { onClick: () => moveSelected(1), title: 'Move down' },
      {
        onClick: () => void insertBlankPage(app, lastIndex + 1),
        title: separate('Insert a blank page'),
      },
      {
        onClick: () => void insertPickedFile(app, lastIndex + 1),
        title: 'Insert a PDF…',
      },
      {
        onClick: () => setChosenIds(pages.map(({ id }) => id)),
        title: separate('Select all the pages'),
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
      moveSelected(step);
    } else if (step !== undefined) {
      choose(
        Math.min(Math.max(currentIndex + step, 0), pages.length - 1),
        event,
      );
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      void deletePages(app, selectedIds);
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

    if (!list || !press || event.pointerType === 'touch') {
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
                  showMenu(
                    createMenu(getMenuItems(), {
                      x: event.clientX,
                      y: event.clientY,
                    }),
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
                  width: THUMBNAIL_WIDTH,
                }}
                tabIndex={-1}
              >
                <Thumbnail page={page} width={THUMBNAIL_WIDTH} />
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
      <div aria-label="Pages" className={classes.actions} role="toolbar">
        <ToolButton
          icon={faRotateLeft}
          label="Rotate to the left"
          onClick={() => void rotatePages(app, selectedIds, -1)}
        />
        <ToolButton
          icon={faRotateRight}
          label="Rotate to the right"
          onClick={() => void rotatePages(app, selectedIds, 1)}
        />
        <ToolButton
          disabled={selectedIds.length === pages.length}
          icon={faTrashCan}
          label={
            selectedIds.length > 1 ? 'Delete the pages' : 'Delete the page'
          }
          onClick={() => void deletePages(app, selectedIds)}
        />
        <ToolButton
          aria-haspopup="menu"
          icon={faEllipsis}
          label="Duplicate, extract, insert"
          onClick={({ currentTarget }) => {
            const { left, top } = currentTarget.getBoundingClientRect();
            showMenu(createMenu(getMenuItems(), { x: left, y: top }));
          }}
        />
      </div>
      {menuElement}
    </>
  );
};
