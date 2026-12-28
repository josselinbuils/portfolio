import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

import { TOOL_KEYS } from '../../hooks/useShortcuts';
import { save } from '../../store/fileActions';
import { setNewField } from '../../store/formActions';
import { insertPickedPicture } from '../../store/objectActions';
import { type Tool, usePDFApp, usePDFState } from '../../store/PDFApp';
import { openSearch } from '../../store/searchActions';
import {
  moveInHistory,
  selectTool,
  startEditing,
} from '../../store/toolActions';
import { zoom } from '../../store/viewActions';
import { FIELD_KINDS } from '../../utils/fieldKinds';
import { getRedactions } from '../../utils/getRedactions';
import { MenuButton } from '../AppMenu/MenuButton';
import { type IconName } from '../Icon';
import { Properties } from '../Properties/Properties';
import { SearchBar } from '../SearchBar/SearchBar';
import { ToolButton } from '../ToolButton';
import classes from './Bar.module.css';
import { HighlightButton } from './components/HighlightButton';
import { LookButton } from './components/LookButton';
import { PopoverButton } from './components/PopoverButton';
import { PropertiesButton } from './components/PropertiesButton';
import { ShapesButton } from './components/ShapesButton';
import { Title } from './components/Title';
import { ZoomField } from './components/ZoomField';
import { getMoreItems } from './helpers/getMoreItems';

export type BarProps = {
  /** Without room for the zoom nor for the field of the search. */
  isCompact: boolean;
};

/** In the title bar: what is needed to read, or the tools. */
export const Bar: FunctionComponent<BarProps> = ({ isCompact }) => {
  const app = usePDFApp();
  const isOpen = usePDFState(({ status }) => status === 'open');
  const isEditing = usePDFState(({ tool }) => isOpen && tool !== 'read');
  const panel = usePDFState((state) => state.panel);

  return (
    // oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- Its buttons are
    <div
      aria-label="PDF tools"
      className={cn(classes.bar, { [classes.editing]: isEditing })}
      // The page keeps the focus, with the text being edited
      onMouseDown={(event) => {
        if ((event.target as Element).closest('button')) {
          event.preventDefault();
        }
      }}
      role="toolbar"
    >
      <div className={classes.scroller}>
        <ToolButton
          disabled={!isOpen}
          icon="sidebar"
          isPressed={isOpen && panel !== undefined}
          label="Side panel"
          onClick={() => app.setState({ panel: panel ? undefined : 'pages' })}
        />
        {isEditing ? <EditingTools /> : <Title />}
      </div>
      {isEditing ? (
        <div className={classes.more}>
          <PropertiesButton />
        </div>
      ) : (
        <ReadingTools isCompact={isCompact} />
      )}
      <ToolButton
        className={classes.edit}
        disabled={!isOpen}
        keys={isEditing ? 'Escape' : TOOL_KEYS.select}
        label={isEditing ? 'Done' : 'Edit'}
        onClick={() =>
          void (isEditing ? selectTool(app, 'read') : startEditing(app))
        }
      >
        {isEditing ? 'Done' : 'Edit'}
      </ToolButton>
    </div>
  );
};

const ReadingTools: FunctionComponent<BarProps> = ({ isCompact }) => {
  const app = usePDFApp();
  const isOpen = usePDFState(({ status }) => status === 'open');
  const isSearching = usePDFState(({ search }) => search !== undefined);

  return (
    <>
      {isOpen && !isCompact && (
        <div aria-label="Zoom" className={classes.zoom} role="group">
          <ToolButton
            icon="minus"
            keys="CtrlCmd+-"
            label="Zoom out"
            onClick={() => zoom(app, 'out')}
          />
          <ZoomField />
          <ToolButton
            icon="plus"
            keys="CtrlCmd++"
            label="Zoom in"
            onClick={() => zoom(app, 'in')}
          />
        </div>
      )}
      <ToolButton
        disabled={!isOpen}
        icon="save"
        keys="CtrlCmd+S"
        label="Save"
        onClick={() => void save(app)}
      />
      <MenuButton
        getItems={() => getMoreItems(app, { hasZooms: isCompact })}
        icon="more"
        label="More"
        side="right"
        width={232}
      />
      {isOpen &&
        (isCompact ? (
          <ToolButton
            icon="search"
            isPressed={isSearching}
            keys="CtrlCmd+F"
            label="Search"
            onClick={() =>
              isSearching
                ? app.setState({ search: undefined })
                : openSearch(app)
            }
          />
        ) : (
          <SearchBar />
        ))}
    </>
  );
};

const EditingTools: FunctionComponent = () => {
  const app = usePDFApp();
  const canRedo = usePDFState((state) => state.canRedo);
  const canUndo = usePDFState(
    (state) =>
      state.canUndo ||
      state.typing?.hasChanged === true ||
      getRedactions(state).length > 0,
  );
  const isSigning = usePDFState((state) => state.isSigning);
  const currentTool = usePDFState((state) => state.tool);
  const toolsRef = useRef<HTMLDivElement>(null);

  // It can be out of the screen on a phone
  useEffect(
    () =>
      toolsRef.current
        ?.querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    [currentTool],
  );

  const getToolProps = (
    tool: Exclude<Tool, 'read'>,
    icon: IconName,
    label: string,
  ) => ({
    icon,
    isPressed: currentTool === tool,
    keys: TOOL_KEYS[tool],
    label,
    onClick: () => void selectTool(app, tool),
  });

  return (
    <>
      <span className={classes.line} />
      <ToolButton
        disabled={!canUndo}
        icon="undo"
        keys="CtrlCmd+Z"
        label="Undo"
        onClick={() => void moveInHistory(app, 'undo')}
      />
      <ToolButton
        disabled={!canRedo}
        icon="redo"
        keys="CtrlCmd+Shift+Z"
        label="Redo"
        onClick={() => void moveInHistory(app, 'redo')}
      />
      <span className={classes.gap} />
      <div className={classes.tools} ref={toolsRef}>
        <ToolButton {...getToolProps('select', 'select', 'Select')} />
        <ToolButton {...getToolProps('text', 'text', 'Add text')} />
        <ToolButton {...getToolProps('ink', 'draw', 'Draw')} />
        <HighlightButton />
        <ShapesButton />
        <ToolButton
          icon="sign"
          isPressed={isSigning}
          label="Sign"
          onClick={() => app.setState({ isSigning: true })}
        />
        <ToolButton {...getToolProps('note', 'note', 'Note')} />
        <ToolButton
          icon="picture"
          label="Insert a picture"
          onClick={() => void insertPickedPicture(app)}
        />
        <MenuButton
          {...getToolProps('field', 'field', 'Form field')}
          getItems={() =>
            FIELD_KINDS.map(({ label, value }) => ({
              label,
              onClick: () => {
                setNewField(app, { type: value });
                void selectTool(app, 'field');
              },
            }))
          }
          width={150}
        />
        <ToolButton {...getToolProps('redact', 'redact', 'Redact')} />
        <span className={classes.line} />
        <LookButton />
        <PopoverButton
          content={<Properties part="text" />}
          hasChevron
          label="Text style"
          name="text"
        >
          <span className={classes.letters}>Aa</span>
        </PopoverButton>
      </div>
      <span className={classes.gap} />
    </>
  );
};
