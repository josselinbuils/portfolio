import { faEllipsis } from '@fortawesome/free-solid-svg-icons/faEllipsis';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { FileButtons } from './components/FileButtons';
import { Popover } from './components/Popover';
import { ToolButton } from './components/ToolButton';
import { ToolGroup } from './components/ToolGroup';
import { ZoomButtons } from './components/ZoomButtons';
import { type ToolbarProps } from './Toolbar';
import classes from './Toolbar.module.css';

/** A single row. The palette has the color picker and the options of the tool. */
export const CompactToolbar: FunctionComponent<ToolbarProps> = ({
  canRedo,
  canUndo,
  onRedo,
  onSetTool,
  onUndo,
  tool,
  ...otherProps
}) => {
  const menuId = useId();

  return (
    <div
      aria-label="Paint tools"
      className={cn(classes.options, classes.compact)}
      role="toolbar"
    >
      <ToolGroup
        label="Selections"
        names={['select', 'lasso', 'object']}
        onSetTool={onSetTool}
        tool={tool}
      />
      <ToolButton
        isActive={tool === 'pencil'}
        name="pencil"
        onClick={() => onSetTool('pencil')}
      />
      <ToolGroup
        label="Shapes"
        names={['rect', 'circle', 'polygon', 'star']}
        onSetTool={onSetTool}
        tool={tool}
      />
      {(['text', 'paintBucket', 'eraser'] as const).map((name) => (
        <ToolButton
          isActive={tool === name}
          key={name}
          name={name}
          onClick={() => onSetTool(name)}
        />
      ))}
      <button
        aria-label="Undo"
        className={cn(classes.tool, classes.undo)}
        disabled={!canUndo}
        onClick={onUndo}
        title="Undo"
        type="button"
      >
        <FontAwesomeIcon icon={faRotateLeft} />
      </button>
      <button
        aria-label="More"
        className={classes.tool}
        popovertarget={menuId}
        title="More"
        type="button"
      >
        <FontAwesomeIcon icon={faEllipsis} />
      </button>
      <Popover className={classes.menu} id={menuId} label="More">
        <button
          className={classes.menuItem}
          disabled={!canRedo}
          onClick={onRedo}
          type="button"
        >
          <FontAwesomeIcon icon={faRotateRight} />
          Redo
        </button>
        <hr />
        <FileButtons isMenu {...otherProps} />
        <hr />
        <div aria-label="Zoom" className={classes.menuZoom} role="group">
          <ZoomButtons isFitting {...otherProps} />
        </div>
      </Popover>
    </div>
  );
};
