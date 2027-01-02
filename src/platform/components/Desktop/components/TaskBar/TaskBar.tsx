import { faExpand } from '@fortawesome/free-solid-svg-icons/faExpand';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { useToolbar } from '@/platform/hooks/useToolbar';
import { useSessionStore } from '@/platform/services/session';
import { getAvailableApps } from '@/platform/utils/getAppDescriptors';

import { useAppTaskDescriptors } from './hooks/useAppTaskDescriptors';
import { useTaskBarOrientation } from './hooks/useTaskBarOrientation';
import { Task } from './Task';
import classes from './TaskBar.module.css';
import { type TaskDescriptor } from './TaskDescriptor';
import { TaskList } from './TaskList';
import { getTaskId } from './utils/getTaskId';

const PINNED_ACTION_TASK_DESCRIPTORS = [
  {
    async action() {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    },
    description: 'Maximize or unmaximize the app.',
    icon: faExpand,
    name: 'Toggle fullscreen',
  },
];

export type TaskBarProps = {
  className?: string;
};

export const TaskBar: FunctionComponent<TaskBarProps> = ({ className }) => {
  const orientation = useTaskBarOrientation();
  const { getToolProps, isToolActive, toolbarProps } = useToolbar(orientation);
  const session = useSessionStore();
  const taskDescriptors = useAppTaskDescriptors(
    useMemo(() => getAvailableApps(session), [session]),
  );
  const { className: toolbarClassName, ...otherToolbarProps } = toolbarProps;
  // The iPhone cannot show a page in fullscreen
  const hasFullscreen =
    typeof document === 'undefined' ||
    'requestFullscreen' in document.documentElement;
  const pinnedTaskDescriptors = hasFullscreen
    ? PINNED_ACTION_TASK_DESCRIPTORS
    : [];

  const renderTask = (taskDescriptor: TaskDescriptor, index: number) => {
    const id = getTaskId(taskDescriptor, index);

    return (
      <Task
        id={id}
        key={id}
        orientation={orientation}
        taskButtonActive={isToolActive(id)}
        taskDescriptor={taskDescriptor}
        tasksCount={taskDescriptors.length + pinnedTaskDescriptors.length}
        {...getToolProps(id)}
      />
    );
  };

  return (
    <div
      className={cn(classes.taskBar, className, toolbarClassName)}
      {...otherToolbarProps}
    >
      <TaskList>{taskDescriptors.map(renderTask)}</TaskList>
      {pinnedTaskDescriptors.map(renderTask)}
    </div>
  );
};
