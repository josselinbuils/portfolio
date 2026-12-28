import cn from 'classnames';
import { Component, type ComponentChildren, createRef, type JSX } from 'preact';
import { type PropsWithChildren } from 'preact/compat';

import { MOBILE_BREAKPOINT_PX, MouseButton } from '@/platform/constants';
import { type Size } from '@/platform/interfaces/Size';
import { noop } from '@/platform/utils/noop';

import { type Box, resizeBox } from './helpers/resizeBox';
import { getTileAt, type Tile, TILE_STYLES } from './helpers/tiles';
import { TitleBar } from './TitleBar';
import classes from './Window.module.css';

const BUTTONS_WIDTH = 86;
const MIN_MOVE = 4;
const MIN_USABLE_SIZE = 20;
const TOOLBAR_HEIGHT = 22;

// The corners come last, to be above the sides
const RESIZE_DIRECTIONS = [
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

/** With Ctrl+Alt. The one without a tile gives its previous box back to the window. */
const TILE_KEYS: Record<string, Tile | undefined> = {
  ArrowDown: undefined,
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'full',
};

export type WindowLayout = {
  /** Out of its tile, and once it is shown. */
  box?: Box;
  minimized?: boolean;
  tile?: Tile;
};

export type WindowProps = PropsWithChildren & {
  active: boolean;
  className?: string;
  id: number;
  keepContentRatio?: boolean;
  maxHeight?: number;
  maxWidth?: number;
  minHeight: number;
  minimizedTopPosition?: number;
  minWidth: number;
  onClose: (id: number) => void;
  onMinimise: (id: number) => void;
  onSelect: (id: number) => void;
  onUnselect: (id: number) => void;
  resizable?: boolean;
  /** Its smallest size in the middle by default. */
  startLayout?: WindowLayout;
  title: string;
  titleBarContent?: ComponentChildren;
  titleClassName?: string;
  visibleAreaSize: Size | undefined;
  zIndex: number;
};

type WindowState = {
  animated: boolean;
  minimized: boolean;
  moving: boolean;
  /** Where the window goes if it is dropped now. */
  nextTile?: Tile;
  resizing: boolean;
  tile?: Tile;
};

export class Window extends Component<WindowProps, WindowState> {
  visible = true;
  readonly windowRef = createRef<HTMLDialogElement>();

  private contentRatio?: number;
  private readonly contentRef = createRef<HTMLElement>();
  private hasBeenActive = false;
  private readonly initialStyle: Box<string>;
  /** Boxes to give back to the window once it is shown, or out of its tile. */
  private readonly lastBoxes: { minimize?: Box; tile?: Box } = {};

  constructor(props: WindowProps) {
    super(props);

    const { minHeight, minWidth } = this.props;

    this.initialStyle = {
      height: `min(${minHeight / 10}rem, 100%)`,
      left: `max((100% - ${minWidth / 10}rem) * 0.5, 0rem)`,
      top: `max((100% - ${minHeight / 10}rem) * 0.2, 0rem)`,
      width: `min(${minWidth / 10}rem, 100%)`,
    };
    this.state = {
      animated: false,
      minimized: false,
      moving: false,
      resizing: false,
    };
  }

  /** The app can first ask what to do. */
  close(): void {
    const { id, onClose } = this.props;
    onClose(id);
  }

  override componentDidMount(): void {
    const {
      active,
      id,
      keepContentRatio,
      minHeight,
      minWidth,
      onUnselect,
      startLayout: { box, minimized, tile } = {},
    } = this.props;

    if (keepContentRatio) {
      const { height, width } = this.getContentSize();
      this.contentRatio = width / height;
    }

    if (box !== undefined) {
      this.setBox(box);
      this.setPosition(box.left, box.top);
    } else {
      this.setSize(minWidth, minHeight);
    }

    if (tile !== undefined) {
      this.lastBoxes.tile = this.getBox();
      this.setStyle(TILE_STYLES[tile]);
      this.setState({ tile });
    }

    if (minimized) {
      this.minimize();
      this.visible = false;
      onUnselect(id);
    } else if (active) {
      this.focus();
    }
  }

  override componentDidUpdate(prevProps: WindowProps): void {
    const { props, state } = this;

    if (state.tile !== undefined) {
      if (!props.resizable && prevProps.resizable) {
        this.leaveTile();
      }
    } else if (
      props.visibleAreaSize !== prevProps.visibleAreaSize &&
      !state.minimized
    ) {
      const { height, left, top, width } = this.getBox();

      if (prevProps.visibleAreaSize === undefined) {
        this.setPosition(left, top);
      } else {
        this.keepInVisibleArea(width, height);
      }
    }
    if (
      props.maxHeight !== prevProps.maxHeight ||
      props.maxWidth !== prevProps.maxWidth ||
      props.minHeight !== prevProps.minHeight ||
      props.minWidth !== prevProps.minWidth
    ) {
      const { minHeight: height, minWidth: width } = props;

      if (this.lastBoxes.tile !== undefined) {
        Object.assign(this.lastBoxes.tile, { height, width });
      } else {
        this.setSize(width, height);
        this.keepInVisibleArea(width, height);
      }
    }
  }

  focus(): void {
    const windowElement = this.windowRef.current;

    if (!windowElement?.contains(document.activeElement)) {
      windowElement?.focus();
    }
  }

  getLayout(): WindowLayout {
    const { lastBoxes, state } = this;
    const { minimized, tile } = state;
    const box =
      lastBoxes.tile ?? (minimized ? lastBoxes.minimize : this.getBox());

    return { box, minimized, tile };
  }

  hide(): void {
    if (this.visible && this.windowRef.current !== null) {
      this.animate(
        () => this.minimize(),
        () => {
          this.visible = false;
        },
      );
    }
  }

  render(): JSX.Element {
    const {
      contentRef,
      handleKeyDown,
      initialStyle,
      props,
      startMove,
      startResize,
      state,
      toggleMaximize,
      unselectIfNoChildFocused,
      windowRef,
    } = this;

    const {
      active,
      children,
      className,
      id,
      onClose,
      onMinimise,
      onSelect,
      resizable = true,
      title,
      titleBarContent,
      titleClassName,
      zIndex,
    } = props;

    const { animated, minimized, moving, nextTile, resizing, tile } = state;
    const frozen = animated || moving || resizing;
    this.hasBeenActive ||= active;

    return (
      <>
        {nextTile && (
          <div
            className={classes.nextTile}
            style={{ ...TILE_STYLES[nextTile], zIndex }}
          />
        )}
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <dialog
          aria-label={`Window: ${title}`}
          className={cn(
            classes.window,
            {
              [classes.active]: active,
              [classes.animated]: animated,
              [classes.minimized]: minimized,
            },
            className,
          )}
          onBlur={unselectIfNoChildFocused}
          onFocus={() => onSelect(id)}
          onKeyDown={handleKeyDown}
          onPointerDown={() => onSelect(id)}
          ref={windowRef}
          style={{ ...initialStyle, zIndex }}
          tabIndex={-1}
        >
          <TitleBar
            className={titleClassName}
            content={titleBarContent}
            frozen={frozen}
            maximized={tile === 'full'}
            onClose={() => onClose(id)}
            onMinimise={() => onMinimise(id)}
            onMoveStart={startMove}
            onToggleMaximize={toggleMaximize}
            showMaximizeButton={resizable}
            title={title}
          />
          <main
            className={cn(classes.content, { [classes.frozen]: frozen })}
            // Some apps take the focus once they are loaded
            inert={!this.hasBeenActive}
            ref={contentRef}
          >
            {children}
          </main>
          {resizable &&
            tile !== 'full' &&
            RESIZE_DIRECTIONS.map((directions) => (
              <div
                aria-hidden
                className={cn(classes.resize, {
                  [classes.bottom]: directions.y > 0,
                  [classes.left]: directions.x < 0,
                  [classes.right]: directions.x > 0,
                  [classes.top]: directions.y < 0,
                })}
                key={`${directions.x} ${directions.y}`}
                // The content keeps the focus
                onMouseDown={(event) => event.preventDefault()}
                onPointerDown={(event) => startResize(event, directions)}
              />
            ))}
        </dialog>
      </>
    );
  }

  show(): void {
    const box = this.lastBoxes.minimize;

    if (!this.visible && box !== undefined) {
      const { tile } = this.state;

      this.animate(
        () => {
          this.setState({ minimized: false });

          if (tile !== undefined) {
            this.setStyle(TILE_STYLES[tile]);
          } else {
            this.setSize(box.width, box.height);
            this.setPosition(box.left, box.top, true);
          }
        },
        () => {
          this.visible = true;

          if (tile === undefined) {
            const { left, top } = this.getBox();
            // The visible area may have changed since the window was minimized
            this.setPosition(left, top);
          }
          if (this.props.active) {
            this.focus();
          }
        },
      );
    }
  }

  startMove = (downEvent: PointerEvent): void => {
    const windowElement = this.windowRef.current;
    const { resizable = true } = this.props;

    if (!canDrag(downEvent) || !windowElement?.offsetParent) {
      return;
    }

    const area = windowElement.offsetParent.getBoundingClientRect();
    const box = this.getBox();
    const freeBox = this.lastBoxes.tile ?? box;
    const dy = box.top - downEvent.clientY;
    let dx = box.left - downEvent.clientX;
    let isLeavingTile = false;
    let isReleased = false;
    let lastMoveEvent = downEvent;

    const drop = () => {
      const { nextTile } = this.state;

      this.setState({ moving: false, nextTile: undefined });

      if (nextTile !== undefined) {
        this.lastBoxes.tile = freeBox;
        this.setTile(nextTile);
      }
    };

    const moveHandler = (moveEvent: PointerEvent) => {
      const { state } = this;
      const moveX = moveEvent.clientX - downEvent.clientX;
      const moveY = moveEvent.clientY - downEvent.clientY;

      if (!state.moving) {
        if (Math.hypot(moveX, moveY) >= MIN_MOVE) {
          this.setState({ moving: true });
        }
        return;
      }

      lastMoveEvent = moveEvent;

      if (!isLeavingTile && this.lastBoxes.tile !== undefined) {
        const widthRatio = freeBox.width / box.width;

        // Keeps the same position on the title bar in proportion to its width
        const { offsetX } = downEvent;
        dx +=
          offsetX * widthRatio > BUTTONS_WIDTH
            ? offsetX * (1 - widthRatio)
            : offsetX - BUTTONS_WIDTH;

        isLeavingTile = true;

        this.animate(
          () => {
            this.setPosition(downEvent.clientX + dx, downEvent.clientY + dy);
            this.setSize(freeBox.width, freeBox.height);
            this.leaveTile();
          },
          () => {
            isLeavingTile = false;
            this.setStyle({ transform: '' });
            this.setPosition(
              lastMoveEvent.clientX + dx,
              lastMoveEvent.clientY + dy,
            );
            if (isReleased) {
              drop();
            }
          },
        );
      }

      if (isLeavingTile) {
        this.setStyle({
          transform: `translate(${moveX / 10}rem, ${moveY / 10}rem)`,
        });
      } else {
        this.setPosition(moveEvent.clientX + dx, moveEvent.clientY + dy);
      }

      const nextTile = resizable ? getTileAt(moveEvent, area) : undefined;

      if (nextTile !== state.nextTile) {
        this.setState({ nextTile });
      }
    };

    followPointer(downEvent, moveHandler, () => {
      isReleased = true;

      if (!isLeavingTile) {
        drop();
      }
    });
  };

  startResize = (
    downEvent: PointerEvent,
    directions: { x: number; y: number },
  ): void => {
    const { visibleAreaSize: area, ...limits } = this.props;

    if (!canDrag(downEvent) || area === undefined) {
      return;
    }

    const { contentRatio: ratio } = this;
    const box = this.getBox();
    const content = ratio ? { frame: this.getFrameSize(), ratio } : undefined;

    const moveHandler = ({ clientX, clientY }: PointerEvent) => {
      if (this.state.tile !== undefined) {
        this.leaveTile();
      }
      const distance = {
        x: clientX - downEvent.clientX,
        y: clientY - downEvent.clientY,
      };

      this.setBox(
        resizeBox(box, directions, distance, { ...limits, area, content }),
      );
    };

    this.setState({ resizing: true });
    followPointer(downEvent, moveHandler, () =>
      this.setState({ resizing: false }),
    );
  };

  toggleMaximize = (): void => {
    this.setTile(this.state.tile === 'full' ? undefined : 'full');
  };

  /** Applies a change of the box with a transition. */
  private animate(change: () => void, onFinished: () => void = noop): void {
    this.setState({ animated: true }, () => {
      change();

      const finish = () => {
        const transitions = (
          this.windowRef.current?.getAnimations() ?? []
        ).filter((animation) => animation instanceof CSSTransition);

        // Another change can start before the end of this one
        if (transitions.length > 0) {
          void Promise.allSettled(
            transitions.map(({ finished }) => finished),
          ).then(finish);
        } else {
          this.setState({ animated: false }, onFinished);
        }
      };

      finish();
    });
  }

  private getBox(): Box {
    const {
      offsetHeight: height = 0,
      offsetLeft: left = 0,
      offsetTop: top = 0,
      offsetWidth: width = 0,
    } = this.windowRef.current ?? {};

    return { height, left, top, width };
  }

  private getContentSize(): { height: number; width: number } {
    const contentElement = this.contentRef.current;
    let width = 0;
    let height = 0;

    if (contentElement !== null) {
      width = contentElement.clientWidth;
      height = contentElement.clientHeight;
    }
    return { height, width };
  }

  /** Size of what surrounds the content. */
  private getFrameSize(): Size {
    const box = this.getBox();
    const content = this.getContentSize();

    return {
      height: box.height - content.height,
      width: box.width - content.width,
    };
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey && event.ctrlKey && Object.hasOwn(TILE_KEYS, event.key)) {
      event.preventDefault();
      this.setTile(TILE_KEYS[event.key]);
    }
  };

  private keepInVisibleArea(width: number, height: number): void {
    const { visibleAreaSize } = this.props;

    if (visibleAreaSize !== undefined) {
      const { left, top } = this.getBox();
      const xMax = Math.max(visibleAreaSize.width - width, 0);
      const yMax = Math.max(visibleAreaSize.height - height, 0);

      if (left > xMax || top > yMax) {
        this.setPosition(Math.min(left, xMax), Math.min(top, yMax));
      }
    }
  }

  /** The window keeps the box it has now. */
  private leaveTile(): void {
    delete this.lastBoxes.tile;
    this.setState({ tile: undefined });
  }

  private minimize(): void {
    const { minimizedTopPosition } = this.props;

    this.lastBoxes.minimize = this.getBox();
    this.setState({ minimized: true });
    this.setSize(0, 0, true);

    if (minimizedTopPosition !== undefined) {
      this.setPosition(60, minimizedTopPosition);
    }
  }

  private setBox(box: Partial<Box>): void {
    this.setStyle(
      Object.fromEntries(
        Object.entries(box).map(([key, value]) => [
          key,
          `${Math.round(value) / 10}rem`,
        ]),
      ),
    );
  }

  private setPosition(x: number, y: number, force = false): void {
    const { visibleAreaSize } = this.props;

    if (!force && visibleAreaSize !== undefined) {
      // This cannot be done when showing again a minimized window because its dimensions are null
      const xMin = -this.getBox().width + MIN_USABLE_SIZE;
      const yMin = 0;
      const xMax = visibleAreaSize.width - BUTTONS_WIDTH - MIN_USABLE_SIZE;
      const yMax = visibleAreaSize.height - TOOLBAR_HEIGHT;

      x = Math.min(Math.max(x, xMin), xMax);
      y = Math.min(Math.max(y, yMin), yMax);
    }

    this.setBox({ left: x, top: y });
  }

  private setSize(width: number, height: number, force = false): void {
    const { maxHeight, maxWidth, minHeight, minWidth, visibleAreaSize } =
      this.props;

    if (visibleAreaSize === undefined) {
      return;
    }

    if (!force) {
      width = Math.max(width, minWidth);
      height = Math.max(height, minHeight);

      if (maxWidth !== undefined) {
        width = Math.min(width, maxWidth);
      }

      if (maxHeight !== undefined) {
        height = Math.min(height, maxHeight);
      }

      width = Math.min(width, visibleAreaSize.width);
      height = Math.min(height, visibleAreaSize.height);

      if (typeof this.contentRatio === 'number') {
        const frame = this.getFrameSize();
        height =
          Math.round((width - frame.width) / this.contentRatio) + frame.height;
      }
    }

    this.setBox({ height, width });
  }

  private setStyle(style: Partial<CSSStyleDeclaration>): void {
    if (this.windowRef.current !== null) {
      Object.assign(this.windowRef.current.style, style);
    }
  }

  /** Fills a part of the screen, or gives its previous box back to the window. */
  private setTile(tile: Tile | undefined): void {
    if (this.props.resizable === false) {
      return;
    }

    this.animate(() => {
      if (tile !== undefined) {
        this.lastBoxes.tile ??= this.getBox();
        this.setStyle(TILE_STYLES[tile]);
        this.setState({ tile });
      } else if (this.lastBoxes.tile !== undefined) {
        const { height, left, top, width } = this.lastBoxes.tile;

        this.setPosition(left, top);
        this.setSize(width, height);
        this.leaveTile();
      }
    });
  }

  private unselectIfNoChildFocused = ({ currentTarget }: FocusEvent): void => {
    const windowRef = this.windowRef.current;

    if (
      !windowRef ||
      currentTarget === windowRef ||
      windowRef.contains(currentTarget as Node | null)
    ) {
      return;
    }

    // Waits for next element to take focus
    setTimeout(() => {
      if (!this.windowRef.current?.contains(document.activeElement)) {
        const { id, onUnselect } = this.props;
        onUnselect(id);
      }
    }, 0);
  };
}

/** The windows always fill the small screens. */
function canDrag({ button, isPrimary }: PointerEvent): boolean {
  return (
    button === MouseButton.Left &&
    isPrimary &&
    window.innerWidth > MOBILE_BREAKPOINT_PX
  );
}

/** Follows a pointer until its release, even over a frame or out of the page. */
function followPointer(
  downEvent: PointerEvent,
  onMove: (moveEvent: PointerEvent) => void,
  onRelease: () => void,
): void {
  const { pointerId } = downEvent;
  const element = downEvent.currentTarget as HTMLElement;

  const moveHandler = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId === pointerId) {
      onMove(moveEvent);
    }
  };

  const releaseHandler = (releaseEvent: PointerEvent) => {
    if (releaseEvent.pointerId === pointerId) {
      element.removeEventListener('pointermove', moveHandler);
      element.removeEventListener('lostpointercapture', releaseHandler);
      onRelease();
    }
  };

  element.setPointerCapture(pointerId);
  element.addEventListener('pointermove', moveHandler);
  element.addEventListener('lostpointercapture', releaseHandler);
}
