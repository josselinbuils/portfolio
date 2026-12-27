import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type Tool, tools } from '../../tools/tools';
import { FileButtons } from './components/FileButtons';
import { ToolButton } from './components/ToolButton';
import { ToolOptions } from './components/ToolOptions';
import { ZoomButtons } from './components/ZoomButtons';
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
  onRedo,
  onSetTool,
  onUndo,
  tool,
  ...otherProps
}) => (
  <div aria-label="Paint tools" className={classes.options} role="toolbar">
    <div
      aria-label="Drawing tools"
      className={cn(classes.group, classes.drawingToolsGroup)}
      role="group"
    >
      {tools.map(({ name }) => (
        <ToolButton
          isActive={tool === name}
          key={name}
          name={name}
          onClick={() => onSetTool(name)}
        />
      ))}
    </div>
    <ToolOptions tool={tool} />
    <div
      aria-label="Zoom"
      className={cn(classes.group, classes.zoomGroup)}
      role="group"
    >
      <ZoomButtons {...otherProps} />
    </div>
    <div aria-label="Actions" className={classes.group} role="group">
      <FileButtons {...otherProps} />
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
