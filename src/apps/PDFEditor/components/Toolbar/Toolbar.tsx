import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faArrowPointer } from '@fortawesome/free-solid-svg-icons/faArrowPointer';
import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons/faEllipsisVertical';
import { faFloppyDisk } from '@fortawesome/free-solid-svg-icons/faFloppyDisk';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen';
import { faFont } from '@fortawesome/free-solid-svg-icons/faFont';
import { faHighlighter } from '@fortawesome/free-solid-svg-icons/faHighlighter';
import { faImage } from '@fortawesome/free-solid-svg-icons/faImage';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlass';
import { faNoteSticky } from '@fortawesome/free-solid-svg-icons/faNoteSticky';
import { faPen } from '@fortawesome/free-solid-svg-icons/faPen';
import { faPrint } from '@fortawesome/free-solid-svg-icons/faPrint';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faSignature } from '@fortawesome/free-solid-svg-icons/faSignature';
import { faStrikethrough } from '@fortawesome/free-solid-svg-icons/faStrikethrough';
import { faTableColumns } from '@fortawesome/free-solid-svg-icons/faTableColumns';
import { faUnderline } from '@fortawesome/free-solid-svg-icons/faUnderline';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { createMenu, MENU_WIDTH } from '@/platform/components/Menu/createMenu';
import { useMenu } from '@/platform/components/Menu/useMenu';

import { TOOL_KEYS } from '../../hooks/useShortcuts';
import { openPickedFile, print, save } from '../../store/fileActions';
import { insertPickedPicture } from '../../store/objectActions';
import { type Tool, usePDFApp, usePDFState } from '../../store/PDFApp';
import { moveInHistory, selectTool } from '../../store/toolActions';
import { getRedactions } from '../../utils/getRedactions';
import { ToolButton } from '../ToolButton';
import { AboutDialog } from './components/AboutDialog';
import { FieldButton } from './components/FieldButton';
import { PageField } from './components/PageField';
import { ZoomField } from './components/ZoomField';
import { getMenuItems } from './helpers/getMenuItems';
import {
  ARROW_ICON,
  ELLIPSE_ICON,
  LINE_ICON,
  RECTANGLE_ICON,
  REDACT_ICON,
} from './helpers/icons';
import classes from './Toolbar.module.css';

type ToolDescriptor = { icon: IconDefinition; label: string; tool: Tool };

const TOOL_GROUPS: { label: string; tools: ToolDescriptor[] }[] = [
  {
    label: 'Content',
    tools: [
      { icon: faArrowPointer, label: 'Select', tool: 'select' },
      { icon: faFont, label: 'Add text', tool: 'text' },
    ],
  },
  {
    label: 'Marks on the text',
    tools: [
      { icon: faHighlighter, label: 'Highlight', tool: 'highlight' },
      { icon: faUnderline, label: 'Underline', tool: 'underline' },
      { icon: faStrikethrough, label: 'Strike out', tool: 'strikeout' },
      { icon: faNoteSticky, label: 'Note', tool: 'note' },
    ],
  },
  {
    label: 'Drawing',
    tools: [
      { icon: faPen, label: 'Pen', tool: 'ink' },
      { icon: LINE_ICON, label: 'Line', tool: 'line' },
      { icon: ARROW_ICON, label: 'Arrow', tool: 'arrow' },
      { icon: RECTANGLE_ICON, label: 'Rectangle', tool: 'rectangle' },
      { icon: ELLIPSE_ICON, label: 'Ellipse', tool: 'ellipse' },
    ],
  },
];

export const Toolbar: FunctionComponent = () => {
  const app = usePDFApp();
  const canRedo = usePDFState((state) => state.canRedo);
  const canUndo = usePDFState(
    (state) =>
      state.canUndo ||
      state.typing?.hasChanged === true ||
      getRedactions(state).length > 0,
  );
  const isOpen = usePDFState(({ status }) => status === 'open');
  const isSearching = usePDFState(({ search }) => search !== undefined);
  const isSigning = usePDFState((state) => state.isSigning);
  const panel = usePDFState((state) => state.panel);
  const currentTool = usePDFState((state) => state.tool);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const { isMenuDisplayed, menuElement, showMenu } = useMenu();

  return (
    // oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- Its buttons are
    <div
      aria-label="PDF tools"
      className={classes.toolbar}
      // The page keeps the focus, with the text being edited
      onMouseDown={(event) => {
        if ((event.target as Element).closest('button')) {
          event.preventDefault();
        }
      }}
      role="toolbar"
    >
      <div aria-label="File" className={classes.group} role="group">
        <ToolButton
          disabled={!isOpen}
          icon={faTableColumns}
          isPressed={panel !== undefined}
          label="Side panel"
          onClick={() => app.setState({ panel: panel ? undefined : 'pages' })}
        />
        <ToolButton
          className={classes.open}
          icon={faFolderOpen}
          keys="CtrlCmd+O"
          label="Open"
          onClick={() => void openPickedFile(app)}
        />
        <ToolButton
          disabled={!isOpen}
          icon={faFloppyDisk}
          keys="CtrlCmd+S"
          label="Save"
          onClick={() => void save(app)}
        />
      </div>
      <div className={classes.tools}>
        <div aria-label="History" className={classes.group} role="group">
          <ToolButton
            disabled={!isOpen || !canUndo}
            icon={faRotateLeft}
            keys="CtrlCmd+Z"
            label="Undo"
            onClick={() => void moveInHistory(app, 'undo')}
          />
          <ToolButton
            disabled={!isOpen || !canRedo}
            icon={faRotateRight}
            keys="CtrlCmd+Shift+Z"
            label="Redo"
            onClick={() => void moveInHistory(app, 'redo')}
          />
        </div>
        {TOOL_GROUPS.map(({ label, tools }) => (
          <div
            aria-label={label}
            className={classes.group}
            key={label}
            role="group"
          >
            {tools.map(({ icon, label: toolLabel, tool }) => (
              <ToolButton
                disabled={!isOpen}
                icon={icon}
                isPressed={isOpen && currentTool === tool}
                key={tool}
                keys={TOOL_KEYS[tool]}
                label={toolLabel}
                onClick={() => void selectTool(app, tool)}
              />
            ))}
          </div>
        ))}
        <div aria-label="Insert" className={classes.group} role="group">
          <ToolButton
            disabled={!isOpen}
            icon={faImage}
            label="Insert a picture"
            onClick={() => void insertPickedPicture(app)}
          />
          <ToolButton
            disabled={!isOpen}
            icon={faSignature}
            isPressed={isSigning}
            label="Sign"
            onClick={() => app.setState({ isSigning: true })}
          />
          <FieldButton isOpen={isOpen} />
          <ToolButton
            disabled={!isOpen}
            icon={REDACT_ICON}
            isPressed={isOpen && currentTool === 'redact'}
            keys={TOOL_KEYS.redact}
            label="Redact"
            onClick={() => void selectTool(app, 'redact')}
          />
        </div>
      </div>
      <div aria-label="View" className={classes.view} role="group">
        {isOpen && (
          <div className={classes.fields}>
            <PageField />
            <ZoomField />
          </div>
        )}
        <ToolButton
          className={classes.print}
          disabled={!isOpen}
          icon={faPrint}
          keys="CtrlCmd+P"
          label="Print"
          onClick={() => void print(app)}
        />
        <ToolButton
          disabled={!isOpen}
          icon={faMagnifyingGlass}
          isPressed={isSearching}
          keys="CtrlCmd+F"
          label="Find"
          onClick={() =>
            app.setState({
              search: isSearching
                ? undefined
                : { activeIndex: -1, isOver: true, matches: [], query: '' },
            })
          }
        />
        <ToolButton
          aria-expanded={isMenuDisplayed}
          aria-haspopup="menu"
          icon={faEllipsisVertical}
          label="More"
          onClick={({ currentTarget }) => {
            const { bottom, right } = currentTarget.getBoundingClientRect();

            showMenu(
              createMenu(
                getMenuItems(app, () => setIsAboutOpen(true)),
                { x: right - MENU_WIDTH, y: bottom + 4 },
              ),
            );
          }}
        />
      </div>
      {menuElement}
      {isAboutOpen && <AboutDialog onClose={() => setIsAboutOpen(false)} />}
    </div>
  );
};
