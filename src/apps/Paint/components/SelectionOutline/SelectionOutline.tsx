import { type FunctionComponent } from 'preact';

import { useSelectionStore } from '../../tools/selection/useSelectionStore';
import classes from './SelectionOutline.module.css';

export type SelectionOutlineProps = {
  height: number;
  width: number;
};

export const SelectionOutline: FunctionComponent<SelectionOutlineProps> = ({
  height,
  width,
}) => {
  const outline = useSelectionStore((state) => state.selection?.outline);

  if (outline === undefined) {
    return null;
  }

  return (
    <svg
      aria-hidden="true"
      className={classes.selectionOutline}
      viewBox={`0 0 ${width} ${height}`}
    >
      <path d={outline} />
      <path className={classes.ants} d={outline} />
    </svg>
  );
};
