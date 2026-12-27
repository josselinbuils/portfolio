import { faAlignCenter } from '@fortawesome/free-solid-svg-icons/faAlignCenter';
import { faAlignLeft } from '@fortawesome/free-solid-svg-icons/faAlignLeft';
import { faAlignRight } from '@fortawesome/free-solid-svg-icons/faAlignRight';
import { faArrowDownAZ } from '@fortawesome/free-solid-svg-icons/faArrowDownAZ';
import { faArrowDownZA } from '@fortawesome/free-solid-svg-icons/faArrowDownZA';
import { faBold } from '@fortawesome/free-solid-svg-icons/faBold';
import { faEllipsisVertical } from '@fortawesome/free-solid-svg-icons/faEllipsisVertical';
import { faFileCirclePlus } from '@fortawesome/free-solid-svg-icons/faFileCirclePlus';
import { faFillDrip } from '@fortawesome/free-solid-svg-icons/faFillDrip';
import { faFloppyDisk } from '@fortawesome/free-solid-svg-icons/faFloppyDisk';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen';
import { faFont } from '@fortawesome/free-solid-svg-icons/faFont';
import { faItalic } from '@fortawesome/free-solid-svg-icons/faItalic';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlass';
import { faPercent } from '@fortawesome/free-solid-svg-icons/faPercent';
import { faRotateLeft } from '@fortawesome/free-solid-svg-icons/faRotateLeft';
import { faRotateRight } from '@fortawesome/free-solid-svg-icons/faRotateRight';
import { faStrikethrough } from '@fortawesome/free-solid-svg-icons/faStrikethrough';
import { faUnderline } from '@fortawesome/free-solid-svg-icons/faUnderline';
import { type FunctionComponent } from 'preact';

import { createMenu } from '@/platform/components/Menu/createMenu';
import { useMenu } from '@/platform/components/Menu/useMenu';
import { isTyping } from '@/platform/utils/isTyping';

import { getCellMenuItems } from '../../helpers/getCellMenuItems';
import {
  changeDecimals,
  getActiveStyle,
  insertSum,
  setStyle,
  sortSelection,
  toggleMerge,
  toggleStyle,
} from '../../store/cellActions';
import {
  getActiveSheet,
  getSelection,
  openNewDocument,
  redoLast,
  save,
  undoLast,
} from '../../store/documentActions';
import { commitEditing } from '../../store/editingActions';
import { toggleFrozen } from '../../store/sheetActions';
import { useSheetStore } from '../../store/useSheetStore';
import { intersects } from '../../store/utils/ranges';
import { type CellStyle } from '../../types/CellStyle';
import { BorderButton } from './components/BorderButton';
import { ColorButton } from './components/ColorButton';
import { LinkButton } from './components/LinkButton';
import { ToolButton } from './components/ToolButton';
import { ToolSelect } from './components/ToolSelect';
import {
  faAlignBottom,
  faAlignMiddle,
  faAlignTop,
  faFreeze,
  faMerge,
  faWrap,
} from './helpers/icons';
import { getNumberFormats } from './helpers/numberFormats';
import classes from './Toolbar.module.css';

export type ToolbarProps = {
  isFinding: boolean;
  /** Gives the keyboard back to the cells. */
  onDone: () => void;
  onOpen: () => void;
  onToggleFinding: () => void;
};

const FONTS = [
  'Arial',
  'Calibri',
  'Cambria',
  'Courier New',
  'Georgia',
  'Helvetica',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
].map((name) => ({ label: name, value: name }));

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72].map(
  (size) => ({ label: String(size), value: String(size) }),
);

const HORIZONTALS = [
  { icon: faAlignLeft, label: 'Align left', value: 'left' },
  { icon: faAlignCenter, label: 'Center', value: 'center' },
  { icon: faAlignRight, label: 'Align right', value: 'right' },
] as const;

const VERTICALS = [
  { icon: faAlignTop, label: 'Align top', value: 'top' },
  { icon: faAlignMiddle, label: 'Align middle', value: 'middle' },
  { icon: faAlignBottom, label: 'Align bottom', value: 'bottom' },
] as const;

export const Toolbar: FunctionComponent<ToolbarProps> = ({
  isFinding,
  onDone,
  onOpen,
  onToggleFinding,
}) => {
  const canRedo = useSheetStore(({ history }) => history.future.length > 0);
  const canUndo = useSheetStore(({ history }) => history.past.length > 0);
  const hasMerge = useSheetStore((state) =>
    getActiveSheet(state).merges.some((merge) =>
      getSelection(state).ranges.some((range) => intersects(range, merge)),
    ),
  );
  const isFrozen = useSheetStore((state) => {
    const { columns, rows } = getActiveSheet(state).frozen;

    return columns + rows > 0;
  });
  const style = useSheetStore(getActiveStyle);
  const { formats, value: format } = getNumberFormats(style.format);
  const { menuElement, showMenu } = useMenu();

  function changeStyle(change: Partial<CellStyle>) {
    setStyle(change);
    onDone();
  }

  /** What is being typed is kept first. */
  function run(action: () => void) {
    return () => {
      if (commitEditing()) {
        action();
      }
    };
  }

  return (
    <div
      aria-label="Tools"
      className={classes.toolbar}
      onMouseDown={(event) => {
        // The keyboard stays with the cells
        if (!isTyping(event)) {
          event.preventDefault();
        }
      }}
      role="toolbar"
      tabIndex={-1}
    >
      <div className={classes.group}>
        <ToolButton
          icon={faFileCirclePlus}
          label="New"
          onClick={run(() => void openNewDocument())}
        />
        <ToolButton
          icon={faFolderOpen}
          keys="CtrlCmd+O"
          label="Open"
          onClick={run(onOpen)}
        />
        <LinkButton onDone={onDone} />
        <ToolButton
          icon={faFloppyDisk}
          keys="CtrlCmd+S"
          label="Save"
          onClick={run(() => void save())}
        />
      </div>
      <div className={classes.group}>
        <ToolButton
          disabled={!canUndo}
          icon={faRotateLeft}
          keys="CtrlCmd+Z"
          label="Undo"
          onClick={run(undoLast)}
        />
        <ToolButton
          disabled={!canRedo}
          icon={faRotateRight}
          keys="CtrlCmd+Shift+Z"
          label="Redo"
          onClick={run(redoLast)}
        />
      </div>
      <div className={classes.group}>
        <ToolSelect
          label="Font"
          onChange={(fontFamily) => changeStyle({ fontFamily })}
          options={FONTS}
          value={style.fontFamily}
          width="9.6rem"
        />
        <ToolSelect
          label="Font size"
          onChange={(fontSize) => changeStyle({ fontSize: Number(fontSize) })}
          options={FONT_SIZES}
          value={String(style.fontSize)}
          width="4.8rem"
        />
      </div>
      <div className={classes.group}>
        <ToolButton
          icon={faBold}
          isPressed={style.isBold ?? false}
          keys="CtrlCmd+B"
          label="Bold"
          onClick={() => toggleStyle('isBold')}
        />
        <ToolButton
          icon={faItalic}
          isPressed={style.isItalic ?? false}
          keys="CtrlCmd+I"
          label="Italic"
          onClick={() => toggleStyle('isItalic')}
        />
        <ToolButton
          icon={faUnderline}
          isPressed={style.isUnderlined ?? false}
          keys="CtrlCmd+U"
          label="Underline"
          onClick={() => toggleStyle('isUnderlined')}
        />
        <ToolButton
          icon={faStrikethrough}
          isPressed={style.isStruck ?? false}
          label="Strikethrough"
          onClick={() => toggleStyle('isStruck')}
        />
        <ColorButton
          color={style.color ?? '#000000'}
          icon={faFont}
          label="Text color"
          noneLabel="Automatic"
          onChange={(color) => changeStyle({ color })}
        />
        <ColorButton
          color={style.fill}
          icon={faFillDrip}
          label="Fill color"
          noneLabel="No fill"
          onChange={(fill) => changeStyle({ fill })}
        />
        <BorderButton />
      </div>
      <div className={classes.group}>
        {HORIZONTALS.map(({ value, ...button }) => (
          <ToolButton
            {...button}
            isPressed={style.horizontal === value}
            key={value}
            onClick={() =>
              setStyle({
                horizontal: style.horizontal === value ? undefined : value,
              })
            }
          />
        ))}
        {VERTICALS.map(({ value, ...button }) => (
          <ToolButton
            {...button}
            isPressed={style.vertical === value}
            key={value}
            onClick={() => setStyle({ vertical: value })}
          />
        ))}
        <ToolButton
          icon={faWrap}
          isPressed={style.isWrapped ?? false}
          label="Wrap text"
          onClick={() => toggleStyle('isWrapped')}
        />
        <ToolButton
          icon={faMerge}
          isPressed={hasMerge}
          label="Merge cells"
          onClick={run(toggleMerge)}
        />
      </div>
      <div className={classes.group}>
        <ToolSelect
          label="Number format"
          onChange={(newFormat) => changeStyle({ format: newFormat })}
          options={formats}
          value={format}
          width="9.6rem"
        />
        <ToolButton
          icon={faPercent}
          isPressed={style.format.includes('%')}
          label="Percent"
          onClick={() =>
            setStyle({ format: style.format.includes('%') ? 'General' : '0%' })
          }
        />
        <ToolButton
          label="Fewer decimals"
          onClick={run(() => changeDecimals(-1))}
        >
          .0
        </ToolButton>
        <ToolButton
          label="More decimals"
          onClick={run(() => changeDecimals(1))}
        >
          .00
        </ToolButton>
      </div>
      <div className={classes.group}>
        <ToolButton
          className={classes.sum}
          label="Sum"
          onClick={run(insertSum)}
        >
          Σ
        </ToolButton>
        <ToolButton
          icon={faArrowDownAZ}
          label="Sort A to Z"
          onClick={run(() => sortSelection(false))}
        />
        <ToolButton
          icon={faArrowDownZA}
          label="Sort Z to A"
          onClick={run(() => sortSelection(true))}
        />
        <ToolButton
          icon={faFreeze}
          isPressed={isFrozen}
          label="Freeze above and left of the cell"
          onClick={run(toggleFrozen)}
        />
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
                createMenu(getCellMenuItems('all'), { x: left, y: bottom + 4 }),
              );
            }
          }}
        />
      </div>
      {menuElement}
    </div>
  );
};
