import cn from 'classnames';
import { type ButtonHTMLAttributes, type Ref, type RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { useMenu } from '@/platform/components/Menu/useMenu';
import { WithTooltip } from '@/platform/components/Tooltip/WithTooltip';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { noop } from '@/platform/utils/noop';

import classes from './Task.module.css';
import { type TaskDescriptor } from './TaskDescriptor';
import { createTaskContextMenu } from './utils/createTaskContextMenu';
import { createTaskRunner } from './utils/createTaskRunner';
import { isAppTaskDescriptor } from './utils/isAppTaskDescriptor';

const LOADER_APPARITION_DELAY_MS = 200;

type TaskProps = ButtonHTMLAttributes & {
  ref?: Ref<HTMLButtonElement>;
  taskButtonActive: boolean;
  taskDescriptor: TaskDescriptor;
  tasksCount: number;
};

export const Task = ({
  onClick = noop,
  ref,
  taskButtonActive,
  taskDescriptor,
  tasksCount,
  ...forwardedProps
}: TaskProps) => {
  const taskRef = ref as unknown as RefObject<HTMLButtonElement | null>;
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const { hideMenu, isMenuDisplayed, menuElement, showMenu } = useMenu();
  const getTaskMenuDescriptor = () =>
    taskRef.current === null
      ? undefined
      : createTaskContextMenu(taskDescriptor, taskRef.current);
  const run = createTaskRunner(taskDescriptor);

  const { description, icon, iconScale = 1, name } = taskDescriptor;

  const windowInstance = isAppTaskDescriptor(taskDescriptor)
    ? taskDescriptor.windowInstance
    : undefined;
  const windowInstanceActive = windowInstance && windowInstance.active;
  const running = !!windowInstance || loading;
  const style = { '--tasks-count': tasksCount };

  useEffect(() => {
    if (taskRef.current !== null && windowInstance !== undefined) {
      const taskClientRect = taskRef.current.getBoundingClientRect();
      const y = Math.round(taskClientRect.top + taskClientRect.height / 3);
      windowManager.setMinimizedTopPosition(windowInstance.id, y);
    }
  }, [taskRef, windowInstance]);

  useKeyMap(
    {
      ArrowRight: () => {
        const taskMenuDescriptor = getTaskMenuDescriptor();

        if (taskMenuDescriptor !== undefined) {
          showMenu({
            ...taskMenuDescriptor,
            makeFirstItemActive: true,
          });
        }
      },
    },
    taskButtonActive,
  );

  useKeyMap({ ArrowLeft: hideMenu }, taskButtonActive && isMenuDisplayed, 2);

  async function runTask(): Promise<void> {
    // Delay loader apparition to avoid displaying it when app already loaded
    const displayLoaderTimeout = setTimeout(
      () => setLoading(true),
      LOADER_APPARITION_DELAY_MS,
    );
    setFailed(false);

    try {
      await run();
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      clearTimeout(displayLoaderTimeout);
      setLoading(false);
    }
  }

  const tooltip = (
    <>
      <header>{name}</header>
      <p className={classes.tooltipBody}>
        {failed
          ? 'It did not work: try again, or reload the page.'
          : description}
      </p>
    </>
  );

  return (
    <WithTooltip
      className={cn(classes.tooltip, {
        [classes.windowInstanceActive]: windowInstanceActive,
      })}
      style={style}
      title={tooltip}
    >
      <button
        aria-label={name}
        className={cn(classes.task, {
          [classes.taskButtonActive]: taskButtonActive && !isMenuDisplayed,
          [classes.windowInstanceActive]:
            windowInstanceActive && !isMenuDisplayed,
        })}
        onClick={(event) => {
          void runTask();
          onClick(event);
        }}
        onContextMenu={(event) => {
          event.preventDefault();

          const taskMenuDescriptor = getTaskMenuDescriptor();

          if (taskMenuDescriptor !== undefined) {
            showMenu(taskMenuDescriptor);
          }
        }}
        ref={taskRef}
        style={style}
        tabIndex={-1}
        type="button"
        {...forwardedProps}
      >
        <FontAwesomeIcon
          className={cn(classes.icon, { [classes.loading]: loading })}
          icon={icon}
          style={{ fontSize: `${iconScale}em` }}
        />
        {running && <div className={classes.runIndicator} />}
        {menuElement}
      </button>
    </WithTooltip>
  );
};
