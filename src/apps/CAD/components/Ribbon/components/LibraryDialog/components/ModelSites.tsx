import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons/faArrowUpRightFromSquare';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { pickFiles } from '@/apps/shared/utils/pickFiles';
import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import modalClasses from '@/platform/components/Modal/Modal.module.css';

import { IMPORT_EXTENSIONS, isImportable } from '../../../../../store/actions';
import { addModel } from '../../../../../store/partActions';
import {
  getSearchUrl,
  MODEL_SITES,
} from '../../../../../utils/partsLibrary/modelSites';
import { createModelCredit } from '../../../../../utils/partsLibrary/partCredit';
import classes from '../LibraryDialog.module.css';
import { SearchField } from './SearchField';

export type ModelSitesProps = {
  /** Dropped or chosen, whatever they are. */
  files: File[];
  onChooseFiles: (files: File[]) => void;
  onClose: () => void;
  onSearch: (change: { query: string }) => void;
  query: string;
};

/** Sites that only their own pages can search, and what was downloaded from them. */
export const ModelSites: FunctionComponent<ModelSitesProps> = ({
  files,
  onChooseFiles,
  onClose,
  onSearch,
  query,
}) => {
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string>();
  const models = files.filter(isImportable);

  async function chooseFiles(): Promise<void> {
    const newFiles = await pickFiles(IMPORT_EXTENSIONS);

    if (newFiles.length > 0) {
      onChooseFiles(newFiles);
    }
  }

  return (
    <>
      <SearchField
        onChange={(newQuery) => onSearch({ query: newQuery })}
        placeholder="Cable clip, drawer handle"
        query={query}
      />
      <p className={modalClasses.note}>
        Search on another site. It opens in a new tab.
      </p>
      <ul className={classes.sites}>
        {MODEL_SITES.map(({ name, searchUrl }) => (
          <li key={name}>
            <a
              className={classes.site}
              href={getSearchUrl(searchUrl, query)}
              rel="noopener noreferrer"
              target="_blank"
            >
              {name}
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} />
            </a>
          </li>
        ))}
      </ul>
      <button
        className={classes.drop}
        onClick={() => void chooseFiles()}
        type="button"
      >
        <strong>
          {models.map(({ name }) => name).join(', ') ||
            'Then drop the downloaded file here'}
        </strong>
        <span className={modalClasses.note}>
          {models.length > 0
            ? 'Or choose another file'
            : 'Or choose it: STEP, STL or 3MF'}
        </span>
      </button>
      {models.length < files.length && (
        <p className={modalClasses.error} role="alert">
          {files.some(({ name }) => /\.zip$/i.test(name))
            ? 'Unzip this file first, then drop the model that is inside.'
            : 'Only STEP, STL and 3MF files can be added here.'}
        </p>
      )}
      {models.length > 0 && (
        <form
          className={modalClasses.form}
          onSubmit={(event) => {
            event.preventDefault();

            if (link.trim() && !createModelCredit('', link)) {
              setLinkError('The link must start with https:// or http://.');
              return;
            }
            onClose();
            void addModel(models, link);
          }}
        >
          <label className={modalClasses.field}>
            Link of the model
            <input
              autoComplete="off"
              inputMode="url"
              onInput={({ currentTarget }) => setLink(currentTarget.value)}
              placeholder="Optional, kept in the credits"
              ref={focusInput}
              value={link}
            />
          </label>
          {linkError && (
            <p className={modalClasses.error} role="alert">
              {linkError}
            </p>
          )}
          <div className={modalClasses.actions}>
            <button className={modalClasses.confirm} type="submit">
              Add to the project
            </button>
          </div>
        </form>
      )}
    </>
  );
};

function focusInput(input: HTMLInputElement | null): void {
  input?.focus();
}
