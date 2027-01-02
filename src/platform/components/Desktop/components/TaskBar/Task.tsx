import cn from 'classnames';
import { type ButtonHTMLAttributes, type Ref, type RefObject } from 'preact';
import { useEffect, useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import {
  type MenuDescriptor,
  useMenu,
} from '@/platform/components/Menu/useMenu';
import { WithTooltip } from '@/platform/components/Tooltip/WithTooltip';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { windowManager } from '@/platform/services/windowManager/windowManager';
import { noop } from '@/platform/utils/noop';

import { useContextMenu } from './hooks/useContextMenu';
import classes from './Task.module.css';
import { type TaskDescriptor } from './TaskDescriptor';
import { createTaskContextMenu } from './utils/createTaskContextMenu';
import { createTaskRunner } from './utils/createTaskRunner';
import { isAppTaskDescriptor } from './utils/isAppTaskDescriptor';

const LOADER_APPARITION_DELAY_MS = 200;

type TaskProps = ButtonHTMLAttributes & {
  orientation: 'horizontal' | 'vertical';
  ref?: Ref<HTMLButtonElement>;
  taskButtonActive: boolean;
  taskDescriptor: TaskDescriptor;
  tasksCount: number;
};

export const Task = ({
  onClick = noop,
  orientation,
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
  const openMenu = (options: Partial<MenuDescriptor> = {}) => {
    const taskMenuDescriptor =
      taskRef.current === null
        ? undefined
        : createTaskContextMenu(taskDescriptor, taskRef.current, orientation);

    if (taskMenuDescriptor !== undefined) {
      showMenu({ ...taskMenuDescriptor, ...options });
    }
  };
  const contextMenuProps = useContextMenu(openMenu, isMenuDisplayed);
  const run = createTaskRunner(taskDescriptor);

  const { description, icon, iconScale = 1, name } = taskDescriptor;

  const windowInstance = isAppTaskDescriptor(taskDescriptor)
    ? taskDescriptor.windowInstance
    : undefined;
  const windowInstanceActive = windowInstance && windowInstance.active;
  const isHorizontal = orientation === 'horizontal';
  const running = !!windowInstance || loading;
  const style = { '--tasks-count': tasksCount };

  useEffect(() => {
    const task = taskRef.current;

    if (task !== null && windowInstance !== undefined) {
      const list = task.parentElement;
      const update = () => {
        const { height, top } = task.getBoundingClientRect();
        const y = Math.round(top + height / 3);
        windowManager.setMinimizedTopPosition(windowInstance.id, y);
      };
      update();
      list?.addEventListener('scrollend', update);

      return () => list?.removeEventListener('scrollend', update);
    }
  }, [taskRef, windowInstance]);

  useEffect(() => {
    if (windowInstanceActive) {
      taskRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [orientation, taskRef, windowInstanceActive]);

  useKeyMap(
    {
      [isHorizontal ? 'ArrowUp' : 'ArrowRight']: () =>
        openMenu({ makeFirstItemActive: true }),
    },
    taskButtonActive,
  );

  // The menu above a row uses the arrows that would close it
  useKeyMap(
    { ArrowLeft: hideMenu },
    taskButtonActive && isMenuDisplayed && !isHorizontal,
    2,
  );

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
        [classes.failed]: failed,
        [classes.horizontal]: isHorizontal,
        [classes.windowInstanceActive]: windowInstanceActive,
      })}
      relativePosition={isHorizontal ? 'top' : 'right'}
      style={style}
      title={tooltip}
    >
      <button
        aria-label={name}
        className={cn(classes.task, {
          [classes.horizontal]: isHorizontal,
          [classes.taskButtonActive]: taskButtonActive && !isMenuDisplayed,
          [classes.windowInstanceActive]:
            windowInstanceActive && !isMenuDisplayed,
        })}
        onClick={(event) => {
          void runTask();
          onClick(event);
        }}
        ref={taskRef}
        style={style}
        tabIndex={-1}
        type="button"
        {...contextMenuProps}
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
