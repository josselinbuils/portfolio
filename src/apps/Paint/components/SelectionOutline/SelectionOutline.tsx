import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { useSelectionStore } from '../../tools/selection/useSelectionStore';
import classes from './SelectionOutline.module.css';

export type SelectionOutlineProps = {
  height: number;
  onMouseDown?: (event: MouseEvent) => void; // makes the inside movable
  width: number;
};

export const SelectionOutline: FunctionComponent<SelectionOutlineProps> = ({
  height,
  onMouseDown,
  width,
}) => {
  const selection = useSelectionStore((state) => state.selection);

  if (!selection) {
    return null;
  }

  return (
    <svg
      aria-hidden="true"
      className={cn(classes.selectionOutline, {
        [classes.movable]: onMouseDown,
      })}
      onContextMenu={(event) => event.preventDefault()}
      onMouseDown={onMouseDown}
      viewBox={`0 0 ${width} ${height}`}
    >
      <g transform={`translate(${selection.x} ${selection.y})`}>
        <path d={selection.outline} />
        <path className={classes.ants} d={selection.outline} />
      </g>
    </svg>
  );
};
