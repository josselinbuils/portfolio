import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type CursorPosition } from '../../interfaces/CursorPosition';
import classes from './StatusBar.module.css';

// Debug toggle, widened to boolean so that its check is not seen as dead code
const DEBUG = true as boolean;

export type StatusBarProps = {
  className?: string;
  cursorPosition: CursorPosition;
};

export const StatusBar: FunctionComponent<StatusBarProps> = ({
  className,
  cursorPosition,
}) => {
  const { offset, x, y } = cursorPosition;
  return (
    <div className={cn(classes.statusBar, className)}>
      {x}:{y}
      {DEBUG && ` (${offset})`}
    </div>
  );
};
