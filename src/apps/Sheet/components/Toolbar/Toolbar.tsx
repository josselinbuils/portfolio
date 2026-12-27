import { faAlignCenter } from '@fortawesome/free-solid-svg-icons/faAlignCenter';
import { faAlignLeft } from '@fortawesome/free-solid-svg-icons/faAlignLeft';
import { faAlignRight } from '@fortawesome/free-solid-svg-icons/faAlignRight';
import { faArrowDownAZ } from '@fortawesome/free-solid-svg-icons/faArrowDownAZ';
import { faArrowDownZA } from '@fortawesome/free-solid-svg-icons/faArrowDownZA';
import { faBold } from '@fortawesome/free-solid-svg-icons/faBold';
import { faFillDrip } from '@fortawesome/free-solid-svg-icons/faFillDrip';
import { faFilter } from '@fortawesome/free-solid-svg-icons/faFilter';
import { faFont } from '@fortawesome/free-solid-svg-icons/faFont';
import { faItalic } from '@fortawesome/free-solid-svg-icons/faItalic';
import { faPercent } from '@fortawesome/free-solid-svg-icons/faPercent';
import { faStrikethrough } from '@fortawesome/free-solid-svg-icons/faStrikethrough';
import { faUnderline } from '@fortawesome/free-solid-svg-icons/faUnderline';
import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { Select } from '@/platform/components/Select/Select';

import {
  changeDecimals,
  getActiveStyle,
  insertSum,
  setStyle,
  sortSelection,
  toggleMerge,
  toggleStyle,
} from '../../store/cellActions';
import { getActiveSheet, getSelection } from '../../store/documentActions';
import { getActiveFilter, toggleFilter } from '../../store/filterActions';
import { toggleFrozen } from '../../store/sheetActions';
import { useSheetStore } from '../../store/useSheetStore';
import { intersects } from '../../store/utils/ranges';
import { getFontFamily } from '../../store/utils/text';
import { type CellStyle } from '../../types/CellStyle';
import { BorderButton } from './components/BorderButton';
import { ColorButton } from './components/ColorButton';
import { InsertButton } from './components/InsertButton/InsertButton';
import { ToolArea } from './components/ToolArea';
import { ToolButton } from './components/ToolButton';
import { afterTyping } from './helpers/afterTyping';
import {
  faAlignBottom,
  faAlignMiddle,
  faAlignTop,
  faFreeze,
  faMerge,
  faSum,
  faWrap,
} from './helpers/icons';
import { getNumberFormats } from './helpers/numberFormats';
import classes from './Toolbar.module.css';

export type ToolbarProps = {
  /** Gives the keyboard back to the cells. */
  onDone: () => void;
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

export const Toolbar: FunctionComponent<ToolbarProps> = ({ onDone }) => {
  const hasMerge = useSheetStore((state) =>
    getActiveSheet(state).merges.some((merge) =>
      getSelection(state).ranges.some((range) => intersects(range, merge)),
    ),
  );
  const hasFilter = useSheetStore(
    (state) => getActiveFilter(state) !== undefined,
  );
  const isFrozen = useSheetStore((state) => {
    const { columns, rows } = getActiveSheet(state).frozen;

    return columns + rows > 0;
  });
  const style = useSheetStore(getActiveStyle);
  const { formats, value: format } = getNumberFormats(style.format);

  function changeStyle(change: Partial<CellStyle>) {
    setStyle(change);
    onDone();
  }

  return (
    <ToolArea className={classes.toolbar} label="Format tools">
      <div className={cn(classes.group, classes.mint)}>
        <Select
          acceptsOthers
          className={cn(classes.select, classes.font)}
          getFontFamily={(fontFamily) => getFontFamily({ fontFamily })}
          label="Font"
          onChange={(fontFamily) => changeStyle({ fontFamily })}
          options={FONTS}
          value={style.fontFamily}
        />
        <Select
          acceptsOthers
          className={cn(classes.select, classes.fontSize)}
          label="Font size"
          onChange={(fontSize) => changeStyle({ fontSize: Number(fontSize) })}
          options={FONT_SIZES}
          value={String(style.fontSize)}
        />
      </div>
      <div className={cn(classes.group, classes.butter)}>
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
      <div className={cn(classes.group, classes.sky)}>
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
          onClick={afterTyping(toggleMerge)}
        />
      </div>
      <div className={cn(classes.group, classes.rose)}>
        <Select
          acceptsOthers
          className={cn(classes.select, classes.format)}
          label="Number format"
          onChange={(newFormat) => changeStyle({ format: newFormat })}
          options={formats}
          value={format}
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
          onClick={afterTyping(() => changeDecimals(-1))}
        >
          .0
        </ToolButton>
        <ToolButton
          label="More decimals"
          onClick={afterTyping(() => changeDecimals(1))}
        >
          .00
        </ToolButton>
      </div>
      <div className={cn(classes.group, classes.peach)}>
        <ToolButton icon={faSum} label="Sum" onClick={afterTyping(insertSum)} />
        <ToolButton
          icon={faArrowDownAZ}
          label="Sort A to Z"
          onClick={afterTyping(() => sortSelection(false))}
        />
        <ToolButton
          icon={faArrowDownZA}
          label="Sort Z to A"
          onClick={afterTyping(() => sortSelection(true))}
        />
        <ToolButton
          icon={faFilter}
          isPressed={hasFilter}
          label="Filter"
          onClick={afterTyping(toggleFilter)}
        />
        <ToolButton
          icon={faFreeze}
          isPressed={isFrozen}
          label="Freeze above and left of the cell"
          onClick={afterTyping(toggleFrozen)}
        />
        <InsertButton />
      </div>
    </ToolArea>
  );
};
