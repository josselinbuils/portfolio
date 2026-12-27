import { type FunctionComponent } from 'preact';
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'preact/hooks';

import { useZoomGestures } from '@/apps/shared/hooks/useZoomGestures';
import { useDynamicRef } from '@/platform/hooks/useDynamicRef';
import { useElementSize } from '@/platform/hooks/useElementSize';

import { getFrameBox } from '../../engine/core/geometry';
import { usePDFApp, usePDFState } from '../../store/PDFApp';
import { cycleSelection, getSelection } from '../../store/selectionActions';
import { type Box, type Point } from '../../types/Geometry';
import { type PageId } from '../../types/Page';
import { PAGE_ATTRIBUTE } from '../../utils/nativeSelection';
import { getSelectionFrame } from '../../utils/selection';
import { findItem } from '../../utils/stack';
import { getCaretFrame } from '../../utils/textPlaces';
import { NoteCard } from './components/NoteCard';
import { getPixelScale } from './components/Page/helpers/getPixelScale';
import { Page } from './components/Page/Page';
import { TypingField } from './components/TypingField';
import {
  getFitScale,
  getLayout,
  type Layout,
  PAGE_GAP,
} from './helpers/getLayout';
import { getVisiblePart } from './helpers/getVisiblePart';
import classes from './Viewer.module.css';

const QUIET_FOCUS_ATTRIBUTE = 'data-quiet-focus';
const REVEAL_MARGIN = 24;
const SCALE_MAX = 10;
const SCALE_MIN = 0.1;
/** Pages kept with the text that is being selected on them. */
const SELECTED_PAGES_MAX = 12;
const SETTLE_MS = 150;

export const Viewer: FunctionComponent = () => {
  const app = usePDFApp();
  const bottomInset = usePDFState((state) => state.bottomInset);
  const fitScaleMax = usePDFState((state) => state.fitScaleMax);
  const pages = usePDFState((state) => state.pages);
  const scale = usePDFState((state) => state.scale);
  const scrollRequest = usePDFState((state) => state.scrollRequest);
  const areaRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  /** As wide as what is on screen, without the scrollbar. */
  const widthRef = useRef<HTMLDivElement>(null);
  /** Stays at the same place on screen during the next change of the layout. */
  const anchorRef = useRef<Point>(undefined);
  /** The page that was asked for, that may not fill most of the window. */
  const askedRef = useRef<{ index: number; top: number }>(undefined);
  const settleTimeoutRef = useRef<number>(undefined);
  const shownRef = useRef<{ layout: Layout; left: number; top: number }>(
    undefined,
  );
  /** Parts of the pages to draw apart, when the zoom is too large to draw them whole. */
  const [details, setDetails] = useState(() => new Map<PageId, Box>());
  const [range, setRange] = useState({ first: 0, last: 0 });
  const [, viewHeight] = useElementSize(scrollerRef);
  const [viewWidth] = useElementSize(widthRef);
  const layout = useMemo(
    () => getLayout(pages, scale, viewWidth),
    [viewWidth, pages, scale],
  );

  const readDetailsRef = useDynamicRef(readDetails);

  /** Finds which pages are on screen. */
  function readView(): void {
    const scroller = scrollerRef.current;
    const count = layout.pages.length;

    if (!scroller || count === 0 || viewWidth === 0) {
      return;
    }
    const { clientHeight, scrollLeft: left, scrollTop: top } = scroller;
    const { stack } = layout;
    const first = Math.max(findItem(stack, top) - 1, 0);
    const last = Math.min(findItem(stack, top + clientHeight) + 1, count - 1);
    const asked = askedRef.current;
    const isThere = asked && Math.abs(asked.top - top) < 2;
    const currentIndex = isThere
      ? Math.min(asked.index, count - 1)
      : findItem(stack, top + clientHeight / 2);
    const selected = getSelectedIndexes(layout).filter(
      (index) =>
        index > first - SELECTED_PAGES_MAX && index < last + SELECTED_PAGES_MAX,
    );
    const newRange = {
      first: Math.min(first, ...selected),
      last: Math.max(last, ...selected),
    };

    shownRef.current = { layout, left, top };

    if (!isThere) {
      askedRef.current = undefined;
    }

    if (newRange.first !== range.first || newRange.last !== range.last) {
      setRange(newRange);
    }
    if (currentIndex !== app.getState().currentIndex) {
      app.setState({ currentIndex });
    }
    window.clearTimeout(settleTimeoutRef.current);
    settleTimeoutRef.current = window.setTimeout(
      () => readDetailsRef.current(),
      SETTLE_MS,
    );
  }

  function readDetails(): void {
    const scroller = scrollerRef.current;

    if (!scroller) {
      return;
    }
    const newDetails = new Map(
      layout.pages
        .slice(range.first, range.last + 1)
        .flatMap((page, offset) => {
          const area =
            getPixelScale(page, scale).isLimited &&
            getVisiblePart(scroller, layout.boxes[range.first + offset], scale);

          return area ? [[page.id, area] as const] : [];
        }),
    );

    if (newDetails.size > 0 || details.size > 0) {
      setDetails(newDetails);
    }
  }

  /** Without the outline, that is only for the keyboard. */
  function focus(): void {
    if (app.getState().typing) {
      app.typingField.current?.focus({ preventScroll: true });
      return;
    }
    scrollerRef.current?.setAttribute(QUIET_FOCUS_ATTRIBUTE, '');
    scrollerRef.current?.focus({ preventScroll: true });
  }

  /** Scrolls to a part of what is scrolled, unless it is already on screen. */
  function reveal({ height, width, x, y }: Box): void {
    const scroller = scrollerRef.current;

    if (!scroller) {
      return;
    }
    const { clientWidth, scrollLeft, scrollTop } = scroller;
    const clientHeight = scroller.clientHeight - bottomInset;

    if (
      y < scrollTop + PAGE_GAP ||
      y + Math.min(height, clientHeight - REVEAL_MARGIN) + PAGE_GAP >
        scrollTop + clientHeight
    ) {
      scroller.scrollTop =
        y - Math.max((clientHeight - height) / 3, REVEAL_MARGIN);
    }
    if (x < scrollLeft || x + width > scrollLeft + clientWidth) {
      scroller.scrollLeft =
        x < scrollLeft || width > clientWidth
          ? x - REVEAL_MARGIN
          : x + width + REVEAL_MARGIN - clientWidth;
    }
  }

  function revealOnPage(pageId: PageId, area: Box): void {
    const index = pages.findIndex(({ id }) => id === pageId);

    if (index !== -1) {
      const { x, y } = layout.boxes[index];

      reveal({
        height: area.height * scale,
        width: area.width * scale,
        x: x + area.x * scale,
        y: y + area.y * scale,
      });
    }
  }

  function applyScrollRequest(): void {
    const scroller = scrollerRef.current;

    if (!scroller || !scrollRequest) {
      return;
    }
    const { box, isOnlyIfHidden, pageId, y = 0 } = scrollRequest;
    const index = pages.findIndex(({ id }) => id === pageId);

    if (box) {
      revealOnPage(pageId, box);
    } else if (
      index !== -1 &&
      !(
        isOnlyIfHidden &&
        getVisiblePart(scroller, layout.boxes[index], scale, 0)
      )
    ) {
      scroller.scrollTop = layout.boxes[index].y + y * scale - PAGE_GAP;
      askedRef.current = { index, top: scroller.scrollTop };
    }
    readView();
  }

  /** What is selected can be hidden by the keyboard of a phone, or by a sheet. */
  function revealSelection(): void {
    const { selection, typing } = app.getState();
    const frame = typing
      ? getCaretFrame(typing.edit.lines, typing.end)
      : getSelectionFrame(getSelection(app));
    const pageId = typing?.pageId ?? selection?.pageId;

    readView();

    if (frame && pageId !== undefined) {
      revealOnPage(pageId, getFrameBox(frame));
    }
  }

  function keepPlace(): void {
    const scroller = scrollerRef.current;
    const shown = shownRef.current;

    if (!scroller || viewWidth === 0) {
      return;
    }
    const { clientHeight, clientWidth } = scroller;
    /** Not 0 when some pages are wider than the window. */
    const middleLeft = (layout.width - clientWidth) / 2;

    if (!shown) {
      scroller.scrollLeft = middleLeft;
      applyScrollRequest();
    } else if (shown.layout !== layout) {
      const anchor = anchorRef.current ?? {
        x: clientWidth / 2,
        // The start of the document stays there
        y: Math.min(clientHeight / 2, shown.top),
      };
      const oldIndex = findItem(shown.layout.stack, shown.top + anchor.y);
      const oldBox = shown.layout.boxes[oldIndex];
      const sameIndex = pages.findIndex(
        ({ id }) => id === shown.layout.pages[oldIndex].id,
      );
      const box =
        layout.boxes[
          sameIndex === -1 ? Math.min(oldIndex, pages.length - 1) : sameIndex
        ];
      const zoom = scale / shown.layout.scale;
      const y = shown.top + anchor.y - oldBox.y;

      scroller.scrollLeft =
        box.width <= clientWidth
          ? middleLeft
          : box.x + (shown.left + anchor.x - oldBox.x) * zoom - anchor.x;
      // The space above the page keeps its height
      scroller.scrollTop = box.y + (y < 0 ? y : y * zoom) - anchor.y;
    }
    anchorRef.current = undefined;
    readView();
  }

  const applyScrollRequestRef = useDynamicRef(applyScrollRequest);
  const keepPlaceRef = useDynamicRef(keepPlace);
  const revealSelectionRef = useDynamicRef(revealSelection);

  useZoomGestures(scrollerRef, {
    getScale: () => app.getState().scale,
    setScale: (newScale, point) =>
      app.viewer.current?.setScale(newScale, point),
  });

  function setScale(newScale: number, point?: Point): void {
    const { left = 0, top = 0 } =
      scrollerRef.current?.getBoundingClientRect() ?? {};

    anchorRef.current = point && { x: point.x - left, y: point.y - top };
    app.setState({
      fitScaleMax: undefined,
      scale: Math.min(Math.max(newScale, SCALE_MIN), SCALE_MAX),
    });
  }

  useImperativeHandle(app.viewer, () => ({
    element: areaRef.current as HTMLElement,
    fitPage: () => {
      const page = pages[app.getState().currentIndex];

      setScale(
        Math.min(
          getFitScale([page], viewWidth),
          (viewHeight - 2 * PAGE_GAP) / page.height,
        ),
      );
      app.setState({ scrollRequest: { pageId: page.id } });
    },
    focus,
    getVisibleArea: () => {
      const { currentIndex } = app.getState();
      const box =
        scrollerRef.current &&
        getVisiblePart(
          scrollerRef.current,
          layout.boxes[currentIndex],
          scale,
          0,
        );

      return box ? { box, pageId: pages[currentIndex].id } : undefined;
    },
    scrollPage: (count) => {
      const scroller = scrollerRef.current;
      scroller?.scrollBy(0, count * (scroller.clientHeight - REVEAL_MARGIN));
    },
    setScale,
  }));

  useEffect(() => {
    app.viewer.current?.focus();
    return () => window.clearTimeout(settleTimeoutRef.current);
  }, [app]);

  useLayoutEffect(() => {
    if (fitScaleMax !== undefined && viewWidth > 0) {
      app.setState({
        scale: Math.min(getFitScale(pages, viewWidth), fitScaleMax),
      });
    }
  }, [app, fitScaleMax, pages, viewWidth]);

  useLayoutEffect(() => keepPlaceRef.current(), [keepPlaceRef, layout]);

  useLayoutEffect(
    () => applyScrollRequestRef.current(),
    [applyScrollRequestRef, scrollRequest],
  );

  useLayoutEffect(
    () => revealSelectionRef.current(),
    [bottomInset, revealSelectionRef, viewHeight, viewWidth],
  );

  return (
    <div className={classes.area} ref={areaRef}>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <section
        aria-label="Pages"
        className={classes.scroller}
        onBlur={({ currentTarget, target }) => {
          // Not when it comes from a field of the pages
          if (target === currentTarget) {
            currentTarget.removeAttribute(QUIET_FOCUS_ATTRIBUTE);
          }
        }}
        onKeyDown={(event) => {
          const { selection, tool } = app.getState();

          if (
            event.key === 'Enter' &&
            event.target === event.currentTarget &&
            tool === 'select' &&
            !selection
          ) {
            // Otherwise it would edit what has just been selected
            event.stopPropagation();
            cycleSelection(app, 1);
          }
        }}
        onScroll={readView}
        ref={scrollerRef}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- To scroll with the keyboard
        tabIndex={0}
      >
        <div ref={widthRef} />
        {viewWidth > 0 && (
          <div
            className={classes.content}
            style={{
              '--scale': scale,
              height: layout.stack.height + bottomInset,
              width: layout.width,
            }}
          >
            {pages.slice(range.first, range.last + 1).map((page, offset) => {
              const index = range.first + offset;

              return (
                <Page
                  box={layout.boxes[index]}
                  detail={details.get(page.id)}
                  index={index}
                  key={page.id}
                  page={page}
                  scale={scale}
                />
              );
            })}
            <TypingField layout={layout} />
            <NoteCard layout={layout} />
          </div>
        )}
      </section>
    </div>
  );
};

/** Pages where the text selected with the browser starts and ends. */
function getSelectedIndexes({ pages }: Layout): number[] {
  const selection = document.getSelection();

  if (!selection || selection.isCollapsed) {
    return [];
  }
  return [selection.anchorNode, selection.focusNode].flatMap((node) => {
    const element = node?.parentElement?.closest(`[${PAGE_ATTRIBUTE}]`);
    const index = pages.findIndex(
      ({ id }) => String(id) === element?.getAttribute(PAGE_ATTRIBUTE),
    );
    return index === -1 ? [] : [index];
  });
}
