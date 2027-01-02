import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { Modal } from '@/platform/components/Modal/Modal';
import { useFileDrop } from '@/platform/hooks/useFileDrop';

import { useCADStore } from '../../../../store/useCADStore';
import { PART_KINDS } from '../../../../utils/partsLibrary/libraryClient';
import { getCredits } from '../../../../utils/partsLibrary/partCredit';
import { CreditList } from './components/CreditList';
import { ModelSites } from './components/ModelSites';
import { StandardParts } from './components/StandardParts';
import classes from './LibraryDialog.module.css';

export type LibraryDialogProps = { onClose: () => void };

const TABS = ['step.parts', '3D model sites'];

/** Found again when the dialog is opened again. */
let lastSearch = { kind: PART_KINDS[0], query: '', tab: TABS[0] };

/** The parts of step.parts, and models of other sites. */
export const LibraryDialog: FunctionComponent<LibraryDialogProps> = ({
  onClose,
}) => {
  const credits = getCredits(useCADStore((state) => state.history.present));
  const [files, setFiles] = useState<File[]>([]);
  const [search, setSearch] = useState(lastSearch);
  const { coverProps, dropProps, isDraggingFiles } = useFileDrop(showFiles);
  const { kind, query, tab } = search;

  function changeSearch(change: Partial<typeof lastSearch>): void {
    lastSearch = { ...lastSearch, ...change };
    setSearch(lastSearch);
  }

  function showFiles(newFiles: File[]): void {
    changeSearch({ tab: TABS[1] });
    setFiles(newFiles);
  }

  return (
    <div
      className={classes.dropArea}
      onDragEnter={keepFromApp}
      onDragOver={keepFromApp}
      onDrop={keepFromApp}
    >
      <div className={classes.dropArea} {...dropProps}>
        <Modal onClose={onClose} title="Library" width={100}>
          <div className={classes.tabs} role="tablist">
            {TABS.map((name) => (
              <button
                aria-selected={tab === name}
                key={name}
                onClick={() => changeSearch({ tab: name })}
                onKeyDown={({ currentTarget, key }) => {
                  if (key === 'ArrowLeft' || key === 'ArrowRight') {
                    const otherTab =
                      currentTarget.nextElementSibling ??
                      currentTarget.previousElementSibling;

                    (otherTab as HTMLButtonElement).click();
                    (otherTab as HTMLButtonElement).focus();
                  }
                }}
                role="tab"
                tabIndex={tab === name ? 0 : -1}
                type="button"
              >
                {name}
              </button>
            ))}
          </div>
          <div aria-label={tab} className={classes.panel} role="tabpanel">
            {tab === TABS[0] ? (
              <StandardParts
                kind={kind}
                onClose={onClose}
                onSearch={changeSearch}
                query={query}
              />
            ) : (
              <ModelSites
                files={files}
                onChooseFiles={showFiles}
                onClose={onClose}
                onSearch={changeSearch}
                query={query}
              />
            )}
          </div>
          {credits.length > 0 && <CreditList credits={credits} />}
          {isDraggingFiles && (
            <div className={classes.cover} {...coverProps}>
              Drop STEP, STL or 3MF files to add them
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
};

/** It also takes the files that are dropped. */
function keepFromApp(event: DragEvent): void {
  event.stopPropagation();
}
