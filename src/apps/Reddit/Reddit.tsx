import cn from 'classnames';
import { useEffect, useRef, useState } from 'preact/hooks';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useStoredState } from '@/platform/hooks/useStoredState';

import { Keyboard } from './components/Keyboard/Keyboard';
import { Screen } from './components/Screen/Screen';
import { createPage } from './helpers/createPage';
import { getKeyAction } from './helpers/getKeyAction';
import { useTerminal } from './hooks/useTerminal';
import { palettes } from './palettes';
import classes from './Reddit.module.css';

/** Height of a cell of the screen divided by its width. */
const CELL_RATIO = 1.25;
const NARROW_GRID = { columns: 30, rows: 28 };
const NARROW_WIDTH = 600;
const WIDE_GRID = { columns: 40, rows: 25 };

const Reddit: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  const [isFolded, setIsFolded] = useState(false);
  const [screen, setScreen] = useStoredState('reddit-screen');
  const terminalRef = useRef<HTMLDivElement>(null);
  const tubeRef = useRef<HTMLDivElement>(null);
  const [terminalWidth] = useElementSize(terminalRef);
  const [tubeWidth, tubeHeight] = useElementSize(tubeRef);

  const isNarrow = terminalWidth < NARROW_WIDTH;
  const grid = isNarrow ? NARROW_GRID : WIDE_GRID;
  const paletteName = screen === 'color' ? 'color' : 'grey';
  const { data, onAction, state } = useTerminal(grid);
  const isTypingCode = state.page === 'kiosk';

  // Whole pixels keep the characters sharp
  const cellWidth = Math.floor(
    Math.min(tubeWidth / grid.columns, tubeHeight / grid.rows / CELL_RATIO),
  );

  // The title bar takes the focus first, and Enter would close the window
  useEffect(focusTerminal, []);

  useKeyMap(
    {
      '*': (event) => {
        const isOnButton = event.target instanceof HTMLButtonElement;
        const action = getKeyAction(event, isTypingCode);

        if (!action || (event.key === 'Enter' && isOnButton)) {
          return false;
        }
        onAction(action);
      },
    },
    active,
  );

  function focusTerminal() {
    terminalRef.current?.focus({ preventScroll: true });
  }

  return (
    <Window
      active={active}
      className={classes.window}
      minHeight={680}
      minWidth={720}
      ref={windowRef}
      title="Reddit"
      titleBarContent={
        <div aria-label="Screen" className={classes.switch} role="group">
          {(['grey', 'color'] as const).map((name) => (
            <button
              aria-pressed={name === paletteName}
              key={name}
              onClick={() => setScreen(name)}
              // The terminal keeps the focus
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              {name === 'grey' ? 'Grey' : 'Colour'}
            </button>
          ))}
        </div>
      }
      titleClassName={classes.titleBar}
      {...injectedWindowProps}
    >
      <div
        className={cn(classes.terminal, { [classes.narrow]: isNarrow })}
        ref={terminalRef}
        tabIndex={-1}
      >
        <div className={classes.stand}>
          <div className={classes.front}>
            <div className={classes.bezel}>
              <div className={classes.tube}>
                <div className={classes.tubeContent} ref={tubeRef}>
                  {cellWidth > 0 && (
                    <Screen
                      cellHeight={Math.floor(cellWidth * CELL_RATIO)}
                      cellWidth={cellWidth}
                      entry={state.entry}
                      grid={grid}
                      isDrawing={state.isDrawing}
                      key={`${state.drawCount}-${!isTypingCode && Boolean(data.comments ?? data.posts)}`}
                      onAction={(action) => {
                        // The button leaves with its page
                        focusTerminal();
                        onAction(action);
                      }}
                      page={createPage(state, data, grid)}
                      palette={palettes[paletteName]}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        {!isNarrow && <div className={classes.hinge} />}
        <Keyboard
          isFolded={isFolded}
          isNarrow={isNarrow}
          isTypingCode={isTypingCode}
          onAction={onAction}
          onFold={setIsFolded}
        />
      </div>
    </Window>
  );
};

export default Reddit;
