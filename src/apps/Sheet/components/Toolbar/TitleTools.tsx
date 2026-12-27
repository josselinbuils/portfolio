import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons/faEllipsisVertical';
import { faFileCirclePlus } from '@fortawesome/free-solid-svg-icons/faFileCirclePlus';
import { faFloppyDisk } from '@fortawesome/free-solid-svg-icons/faFloppyDisk';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlass';
import { faPrint } from '@fortawesome/free-solid-svg-icons/faPrint';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import cn from 'classnames';
import { type FunctionComponent, type RefObject } from 'preact';

import { useMenu } from '@/platform/components/Menu/useMenu';

import { createSheetMenu } from '../../helpers/createSheetMenu';
import { getCellMenuItems } from '../../helpers/getCellMenuItems';
import {
  openNewDocument,
  redoLast,
  save,
  undoLast,
} from '../../store/documentActions';
import { commitEditing } from '../../store/editingActions';
import { print } from '../../store/printActions';
import { useSheetStore } from '../../store/useSheetStore';
import { LinkButton } from './components/LinkButton';
import { ToolArea } from './components/ToolArea';
import { ToolButton } from './components/ToolButton';
import { afterTyping } from './helpers/afterTyping';
import classes from './Toolbar.module.css';

export type TitleToolsProps = {
  areaRef: RefObject<HTMLDivElement | null>;
  isFinding: boolean;
  /** Gives the keyboard back to the cells. */
  onDone: () => void;
  onOpen: () => void;
  onToggleFinding: () => void;
};

/** On both sides of the title of the window. */
export const TitleTools: FunctionComponent<TitleToolsProps> = ({
  areaRef,
  isFinding,
  onDone,
  onOpen,
  onToggleFinding,
}) => {
  const canRedo = useSheetStore(({ history }) => history.future.length > 0);
  const canUndo = useSheetStore(({ history }) => history.past.length > 0);
  const { menuElement, showMenu } = useMenu();

  return (
    <ToolArea
      areaRef={areaRef}
      className={classes.titleTools}
      label="Document tools"
    >
      <div className={cn(classes.group, classes.peach)}>
        <ToolButton
          icon={faFileCirclePlus}
          label="New"
          onClick={afterTyping(() => void openNewDocument())}
        />
        <ToolButton
          icon={faFolderOpen}
          keys="CtrlCmd+O"
          label="Open"
          onClick={afterTyping(onOpen)}
        />
        <LinkButton onDone={onDone} />
        <ToolButton
          icon={faFloppyDisk}
          keys="CtrlCmd+S"
          label="Save"
          onClick={afterTyping(() => void save())}
        />
        <ToolButton
          icon={faPrint}
          keys="CtrlCmd+P"
          label="Print"
          onClick={afterTyping(() => void print())}
        />
      </div>
      <div className={classes.group}>
        <ToolButton
          disabled={!canUndo}
          icon={faRotateLeft}
          keys="CtrlCmd+Z"
          label="Undo"
          onClick={afterTyping(undoLast)}
        />
        <ToolButton
          disabled={!canRedo}
          icon={faRotateRight}
          keys="CtrlCmd+Shift+Z"
          label="Redo"
          onClick={afterTyping(redoLast)}
        />
      </div>
      <div className={classes.group}>
        <ToolButton
          icon={faMagnifyingGlass}
          isPressed={isFinding}
          keys="CtrlCmd+F"
          label="Find and replace"
          onClick={onToggleFinding}
        />
        <ToolButton
          aria-haspopup="menu"
          icon={faEllipsisVertical}
          label="Rows and columns"
          onClick={({ currentTarget }) => {
            const { bottom, left } = currentTarget.getBoundingClientRect();

            if (commitEditing()) {
              showMenu(
                createSheetMenu(getCellMenuItems('all'), {
                  x: left,
                  y: bottom + 4,
                }),
              );
            }
          }}
        />
      </div>
      {menuElement}
    </ToolArea>
  );
};
