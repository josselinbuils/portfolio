import { faTimes } from '@fortawesome/free-solid-svg-icons/faTimes';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import {
  type MenuDescriptor,
  type MenuItemDescriptor,
} from '@/platform/components/Menu/Menu';
import { windowManager } from '@/platform/services/windowManager/windowManager';

import classes from '../Task.module.css';
import { type TaskDescriptor } from '../TaskDescriptor';
import { isAppTaskDescriptor } from './isAppTaskDescriptor';

const BORDER_RADIUS_MARGIN_PX = 6;

export function createTaskContextMenu(
  taskDescriptor: TaskDescriptor,
  taskElement: HTMLElement,
  orientation: 'horizontal' | 'vertical',
): MenuDescriptor | undefined {
  if (!isAppTaskDescriptor(taskDescriptor)) {
    return undefined;
  }

  const { icon, name, windowInstance } = taskDescriptor;
  const { height, left, right, top, width } =
    taskElement.getBoundingClientRect();
  const items: MenuItemDescriptor[] = [
    {
      onClick: () => void windowManager.openApp(taskDescriptor),
      title: (
        <>
          <div className={classes.contextMenuIcon}>
            <FontAwesomeIcon icon={icon} />
          </div>
          {name}
        </>
      ),
    },
  ];

  if (windowInstance !== undefined) {
    items.push({
      onClick: () => windowInstance.windowRef.current?.close(),
      title: (
        <>
          <div className={classes.contextMenuIcon}>
            <FontAwesomeIcon icon={faTimes} />
          </div>
          Close
        </>
      ),
    });
  }

  if (orientation === 'horizontal') {
    const isOnRight = left + right > window.innerWidth;

    return {
      className: classes.contextMenu,
      items,
      position: { x: isOnRight ? 'auto' : Math.max(left, 0), y: 'auto' },
      style: {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        bottom: window.innerHeight - top,
        minWidth: width,
        right: isOnRight ? Math.max(window.innerWidth - right, 0) : undefined,
      },
    };
  }

  return {
    className: classes.contextMenu,
    items,
    position: { x: right, y: top },
    style: {
      borderBottomLeftRadius: 0,
      borderTopLeftRadius: 0,
      marginLeft: -BORDER_RADIUS_MARGIN_PX,
      minHeight: height,
      paddingLeft: BORDER_RADIUS_MARGIN_PX,
    },
  };
}
