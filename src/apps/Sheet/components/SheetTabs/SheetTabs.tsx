import { faPlus } from '@fortawesome/free-solid-svg-icons/faPlus';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import { separate } from '@/platform/components/Menu/createMenu';
import {
  type MenuItemDescriptor,
  useMenu,
} from '@/platform/components/Menu/useMenu';

import { createSheetMenu } from '../../helpers/createSheetMenu';
import { getPageNumbers } from '../../print/helpers/pageNumbers';
import { exportCsv } from '../../store/documentActions';
import { commitEditing } from '../../store/editingActions';
import { togglePageNumbers } from '../../store/printActions';
import {
  activateSheet,
  addSheet,
  deleteSheet,
  duplicateSheet,
  moveSheet,
  renameSheet,
  setSheetHidden,
} from '../../store/sheetActions';
import { useSheetStore } from '../../store/useSheetStore';
import { getTypingCaret } from '../../utils/getTypingCaret';
import { SheetTab } from './components/SheetTab';
import classes from './SheetTabs.module.css';

export type SheetTabsProps = {
  onDone: () => void;
};

export const SheetTabs: FunctionComponent<SheetTabsProps> = ({ onDone }) => {
  const activeId = useSheetStore(({ sheetId }) => sheetId);
  const sheets = useSheetStore(
    ({ history }) => history.present.workbook.sheets,
  );
  const [renamedId, setRenamedId] = useState<string>();
  const { menuElement, showMenu } = useMenu();

  function getPrintItems(sheetId: string): MenuItemDescriptor[] {
    const settings = sheets.find(({ id }) => id === sheetId)?.print;
    const numbers = settings ? getPageNumbers(settings.headerFooter) : 'none';

    return numbers === 'other'
      ? []
      : [
          {
            onClick: () => togglePageNumbers(sheetId),
            title:
              numbers === 'none'
                ? 'Number printed pages'
                : "Don't number printed pages",
          },
        ];
  }

  function openMenu(sheetId: string, position: { x: number; y: number }) {
    if (!commitEditing()) {
      return;
    }
    activateSheet(sheetId);
    showMenu(
      createSheetMenu(
        [
          { onClick: () => setRenamedId(sheetId), title: 'Rename' },
          { onClick: () => duplicateSheet(sheetId), title: 'Duplicate' },
          { onClick: () => deleteSheet(sheetId), title: 'Delete' },
          {
            onClick: () => moveSheet(sheetId, -1),
            title: separate('Move left'),
          },
          { onClick: () => moveSheet(sheetId, 1), title: 'Move right' },
          { onClick: () => setSheetHidden(sheetId, true), title: 'Hide' },
          ...sheets
            .filter(({ isHidden }) => isHidden)
            .map(({ id, name }) => ({
              onClick: () => setSheetHidden(id, false),
              title: `Show ${name}`,
            })),
          {
            onClick: () => exportCsv(sheetId),
            title: separate('Download as CSV'),
          },
          ...getPrintItems(sheetId),
        ],
        position,
      ),
    );
  }

  return (
    <div className={classes.sheetTabs}>
      <div aria-label="Sheets" className={classes.tabs} role="tablist">
        {sheets
          .filter(({ id, isHidden }) => !isHidden || id === activeId)
          .map(({ id, name }) => (
            <SheetTab
              isActive={id === activeId}
              isRenaming={id === renamedId}
              key={id}
              name={name}
              onOpenMenu={(position) => openMenu(id, position)}
              onRename={(newName) => {
                if (newName === undefined || renameSheet(id, newName)) {
                  setRenamedId(undefined);
                  onDone();
                }
              }}
              onSelect={() => activateSheet(id, getTypingCaret())}
              onStartRenaming={() => setRenamedId(id)}
            />
          ))}
      </div>
      <button
        aria-label="Add a sheet"
        className={classes.addButton}
        onClick={() => {
          if (commitEditing()) {
            addSheet();
          }
        }}
        onMouseDown={(event) => event.preventDefault()}
        title="Add a sheet"
        type="button"
      >
        <FontAwesomeIcon icon={faPlus} />
      </button>
      {menuElement}
    </div>
  );
};
