import { type FunctionComponent } from 'preact';

import { TaskBar } from './components/TaskBar/TaskBar';
import { VisibleArea } from './components/VisibleArea/VisibleArea';
import classes from './Desktop.module.css';
import { usePageAddress } from './hooks/usePageAddress';

export const Desktop: FunctionComponent = () => {
  usePageAddress();

  return (
    <div className={classes.desktop}>
      <TaskBar className={classes.taskBar} />
      <VisibleArea />
    </div>
  );
};
