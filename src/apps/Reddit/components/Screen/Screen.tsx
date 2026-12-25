import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type Palette } from '../../palettes';
import { type ScreenPage, type ScreenText } from '../../types/ScreenPage';
import { type Grid, type TerminalAction } from '../../types/Terminal';
import { Mosaic } from './components/Mosaic/Mosaic';
import { PHONE_PATH } from './constants';
import { getDrawingOrder } from './helpers/getDrawingOrder';
import classes from './Screen.module.css';

const PHONE_SIZE = { height: 10, width: 24 };

type ScreenProps = {
  cellHeight: number;
  cellWidth: number;
  entry: string;
  grid: Grid;
  isDrawing: boolean;
  onAction: (action: TerminalAction) => void;
  page: ScreenPage;
  palette: Palette;
};

export const Screen: FunctionComponent<ScreenProps> = ({
  cellHeight,
  cellWidth,
  entry,
  grid,
  isDrawing,
  onAction,
  page,
  palette,
}) => {
  const { buttons, field, phone, photo, picture, texts } = page;
  const order = getDrawingOrder(page);

  function getBox(
    box: { x: number; y: number },
    width: number,
    height: number,
  ): Record<string, number | string> {
    const { length = 0, start = 0 } = order.get(box) ?? {};

    return {
      '--length': length,
      '--start': start,
      height: height * cellHeight,
      left: box.x * cellWidth,
      top: box.y * cellHeight,
      width: width * cellWidth,
    };
  }

  function renderText(text: ScreenText) {
    const lines = text.text.split('\n');
    const width = text.width ?? Math.max(...lines.map(({ length }) => length));
    const Tag = text.isHeading ? 'h1' : 'span';

    return (
      <Tag
        className={cn(classes.text, text.size && classes[text.size], {
          [classes.blinking]: text.isBlinking,
        })}
        key={`${text.x}-${text.y}`}
        style={{
          ...getBox(text, width, lines.length),
          background: text.background && palette[text.background],
          color: palette[text.color ?? 'white'],
        }}
      >
        {text.text}
      </Tag>
    );
  }

  return (
    // The keys of the computer are handled by the terminal
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      className={cn(classes.screen, { [classes.drawing]: isDrawing })}
      onClick={() => onAction({ type: 'endDrawing' })}
      style={{
        fontSize: cellWidth,
        height: grid.rows * cellHeight,
        lineHeight: `${cellHeight}px`,
        width: grid.columns * cellWidth,
      }}
    >
      {texts.map(renderText)}
      {buttons.map((button) => (
        <button
          className={classes.button}
          key={`${button.x}-${button.y}`}
          onClick={(event) => {
            event.stopPropagation();
            onAction(button.action);
          }}
          style={getBox(button, button.width, button.height)}
          type="button"
        >
          {button.texts.map(renderText)}
        </button>
      ))}
      {field && (
        <span
          aria-live="polite"
          className={classes.text}
          style={{
            ...getBox(field, field.length, 1),
            color: palette.yellow,
          }}
        >
          {entry}
          <span className={classes.cursor} />
          <span style={{ color: palette.white }}>
            {'.'.repeat(Math.max(0, field.length - entry.length - 1))}
          </span>
        </span>
      )}
      {picture && (
        <div
          className={classes.picture}
          style={getBox(picture, picture.columns, picture.rows)}
        >
          <Mosaic
            alt={picture.alt}
            columns={picture.columns}
            palette={palette}
            rows={picture.rows}
            url={picture.image.thumbnailUrl}
          />
        </div>
      )}
      {photo && (
        <img
          alt={photo.alt}
          className={classes.photo}
          src={photo.url}
          style={{
            height: (photo.height - 0.8) * cellHeight,
            top: (photo.y + 0.4) * cellHeight,
          }}
        />
      )}
      {phone && (
        <svg
          aria-hidden
          className={classes.phone}
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
          style={getBox(phone, PHONE_SIZE.width, PHONE_SIZE.height)}
          viewBox="0 0 48 30"
        >
          <path d={PHONE_PATH} fill={palette.white} />
        </svg>
      )}
    </div>
  );
};
