import { faFile } from '@fortawesome/free-regular-svg-icons/faFile';
import { faFloppyDisk } from '@fortawesome/free-regular-svg-icons/faFloppyDisk';
import { faFolderOpen } from '@fortawesome/free-regular-svg-icons/faFolderOpen';
import { faMagnifyingGlassMinus } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlassMinus';
import { faMagnifyingGlassPlus } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlassPlus';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faUpRightAndDownLeftFromCenter } from '@fortawesome/free-solid-svg-icons/faUpRightAndDownLeftFromCenter';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import { FONT_OPTIONS, LINE_WIDTHS, ZOOM_LEVELS } from '../../constants';
import { usePolygonStarStore } from '../../tools/draw/polygonStar';
import { useRectStore } from '../../tools/draw/shapes';
import { useDrawStore } from '../../tools/draw/useDrawStore';
import { useTextStore } from '../../tools/text';
import { type Tool, tools } from '../../tools/tools';
import classes from './Toolbar.module.css';

export type ToolbarProps = {
  canRedo: boolean;
  canUndo: boolean;
  onClear: () => void;
  onEnlarge: () => void;
  onOpenImage: () => void;
  onRedo: () => void;
  onResetZoom: () => void;
  onSaveImage: () => void;
  onSetTool: (t: Tool) => void;
  onUndo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  tool: Tool;
  zoom: number;
};

export const Toolbar: FunctionComponent<ToolbarProps> = ({
  canRedo,
  canUndo,
  onClear,
  onEnlarge,
  onOpenImage,
  onRedo,
  onResetZoom,
  onSaveImage,
  onSetTool,
  onUndo,
  onZoomIn,
  onZoomOut,
  tool,
  zoom,
}) => {
  const showFillTip = ['circle', 'polygon', 'rect', 'star'].includes(tool);
  const showLineWidth = [
    'circle',
    'eraser',
    'pencil',
    'polygon',
    'rect',
    'star',
  ].includes(tool);
  const showTextOptions = tool === 'text';
  const showPolygonStarOptions = ['polygon', 'star'].includes(tool);
  const showRectOptions = tool === 'rect';
  const showToolOptions =
    showLineWidth ||
    showTextOptions ||
    showPolygonStarOptions ||
    showRectOptions;

  const cornerRadius = useRectStore((state) =>
    showRectOptions ? state.cornerRadius : 0,
  );
  const sides = usePolygonStarStore((state) =>
    showPolygonStarOptions ? state.sides : 5,
  );
  const fontFamily = useTextStore((state) =>
    showTextOptions ? state.fontFamily : '',
  );
  const fontSize = useTextStore((state) =>
    showTextOptions ? state.fontSize : 0,
  );
  const lineWidth = useDrawStore((state) =>
    showLineWidth ? state.lineWidth : 0,
  );
  const isFilled = useDrawStore((state) => state.isFilled);
  const isRegular = useDrawStore((state) => state.isRegular);

  return (
    <div aria-label="Paint tools" className={classes.options} role="toolbar">
      <div
        aria-label="Drawing tools"
        className={cn(classes.group, classes.drawingToolsGroup)}
        role="group"
      >
        {tools.map(({ description, icon, name }) => (
          <button
            aria-label={description}
            aria-pressed={tool === name}
            className={cn(classes.tool, {
              [classes.active]: tool === name,
            })}
            key={name}
            onClick={() => onSetTool(name)}
            title={description}
            type="button"
          >
            <FontAwesomeIcon className={classes[`${name}Icon`]} icon={icon} />
          </button>
        ))}
      </div>
      {showToolOptions && (
        <div aria-label="Tool options" className={classes.group} role="group">
          {showLineWidth && (
            <>
              <input
                aria-label="Stroke width"
                aria-valuetext={`${lineWidth}px`}
                className={classes.slider}
                max={LINE_WIDTHS.length - 1}
                min={0}
                onInput={(event) =>
                  useDrawStore.setState({
                    lineWidth: LINE_WIDTHS[event.currentTarget.valueAsNumber],
                  })
                }
                title="Stroke width ([ and ])"
                type="range"
                value={LINE_WIDTHS.indexOf(lineWidth)}
              />
              <span aria-hidden="true" className={classes.sliderValue}>
                {lineWidth} px
              </span>
            </>
          )}
          {showRectOptions && (
            <>
              <span aria-hidden="true" className={classes.label}>
                Radius
              </span>
              <input
                aria-label="Corner radius"
                className={classes.numberInput}
                min={0}
                onInput={(event) => {
                  useRectStore.setState({
                    cornerRadius: +(event.target as HTMLInputElement).value,
                  });
                }}
                type="number"
                value={cornerRadius}
              />
            </>
          )}
          {showPolygonStarOptions && (
            <>
              <span aria-hidden="true" className={classes.label}>
                {tool === 'polygon' ? 'Sides' : 'Branches'}
              </span>
              <input
                aria-label="Number of sides"
                className={classes.numberInput}
                max={12}
                min={3}
                onInput={(event) => {
                  usePolygonStarStore.setState({
                    sides: +(event.target as HTMLInputElement).value,
                  });
                }}
                type="number"
                value={sides}
              />
            </>
          )}
          {showTextOptions && (
            <>
              <span aria-hidden="true" className={classes.label}>
                Size
              </span>
              <input
                aria-label="Font size"
                className={classes.numberInput}
                max={200}
                min={8}
                onInput={(event) => {
                  useTextStore.setState({
                    fontSize: +(event.target as HTMLInputElement).value,
                  });
                }}
                type="number"
                value={fontSize}
              />
              <span aria-hidden="true" className={classes.label}>
                Font
              </span>
              <Select
                className={classes.selectInput}
                label="Font family"
                onChange={(newFamily) =>
                  useTextStore.setState({ fontFamily: newFamily })
                }
                options={FONT_OPTIONS}
                value={fontFamily}
              />
            </>
          )}
        </div>
      )}
      {showFillTip && (
        <div
          aria-label="Mouse button hints"
          className={cn(classes.group, classes.mouseOnly)}
          role="group"
        >
          <span aria-label="Right click" className={classes.mouseIcon}>
            <span className={cn(classes.mouseHalf, classes.mouseHalfLeft)} />
            <span className={cn(classes.mouseHalf, classes.mouseHalfRight)} />
          </span>
          <span className={classes.fillTipLabel}>Fill</span>
        </div>
      )}
      {showFillTip && (
        <div
          aria-label="Shape options"
          className={cn(classes.group, classes.touchOnly)}
          role="group"
        >
          <button
            aria-pressed={isFilled}
            className={cn(classes.actionBtn, classes.toggle)}
            onClick={() => useDrawStore.setState({ isFilled: !isFilled })}
            type="button"
          >
            Fill
          </button>
          {['circle', 'rect'].includes(tool) && (
            <button
              aria-label="Same width and height"
              aria-pressed={isRegular}
              className={cn(classes.actionBtn, classes.toggle)}
              onClick={() => useDrawStore.setState({ isRegular: !isRegular })}
              type="button"
            >
              1:1
            </button>
          )}
        </div>
      )}
      <div
        aria-label="Zoom"
        className={cn(classes.group, classes.zoomGroup)}
        role="group"
      >
        <button
          aria-label="Zoom out"
          className={classes.actionBtn}
          disabled={zoom <= ZOOM_LEVELS[0]}
          onClick={onZoomOut}
          title="Zoom out"
          type="button"
        >
          <FontAwesomeIcon icon={faMagnifyingGlassMinus} />
        </button>
        <button
          aria-label={`Zoom: ${Math.round(zoom * 100)}% — click to reset`}
          className={classes.zoomLabel}
          onClick={onResetZoom}
          title="Reset zoom"
          type="button"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          aria-label="Zoom in"
          className={classes.actionBtn}
          disabled={zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
          onClick={onZoomIn}
          title="Zoom in"
          type="button"
        >
          <FontAwesomeIcon icon={faMagnifyingGlassPlus} />
        </button>
      </div>
      <div aria-label="Actions" className={classes.group} role="group">
        <button
          aria-label="New image"
          className={classes.actionBtn}
          onClick={onClear}
          title="New"
          type="button"
        >
          <FontAwesomeIcon icon={faFile} />
        </button>
        <button
          aria-label="Open image"
          className={classes.actionBtn}
          onClick={onOpenImage}
          title="Open"
          type="button"
        >
          <FontAwesomeIcon icon={faFolderOpen} />
        </button>
        <button
          aria-label="Save image"
          className={classes.actionBtn}
          onClick={onSaveImage}
          title="Save (⌘S)"
          type="button"
        >
          <FontAwesomeIcon icon={faFloppyDisk} />
        </button>
        <button
          aria-label="Enlarge the image"
          className={classes.actionBtn}
          onClick={onEnlarge}
          title="Enlarge the image twice, with AI"
          type="button"
        >
          <FontAwesomeIcon icon={faUpRightAndDownLeftFromCenter} />
        </button>
        <button
          aria-label="Undo"
          className={classes.actionBtn}
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (⌘Z)"
          type="button"
        >
          <FontAwesomeIcon icon={faRotateLeft} />
        </button>
        <button
          aria-label="Redo"
          className={classes.actionBtn}
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (⌘⇧Z)"
          type="button"
        >
          <FontAwesomeIcon icon={faRotateRight} />
        </button>
      </div>
    </div>
  );
};
