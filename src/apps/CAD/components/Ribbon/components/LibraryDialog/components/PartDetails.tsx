import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { formatSize } from '@/apps/shared/utils/formatSize';

import { usePartVariants } from '../../../../../hooks/usePartVariants';
import { addPart } from '../../../../../store/partActions';
import { type Product } from '../../../../../utils/partsLibrary/groupParts';
import { MAX_FILE_SIZE } from '../../../../../utils/partsLibrary/libraryClient';
import {
  getPartUrl,
  LICENCES_URL,
} from '../../../../../utils/partsLibrary/partCredit';
import { getPartName } from '../../../../../utils/partsLibrary/partNames';
import modalClasses from '../../../../Modal/Modal.module.css';
import { PartSizeFields } from '../../../../PartSizeFields/PartSizeFields';
import { ProjectPicture } from '../../../../ProjectDialogs/components/ProjectPicture';
import classes from '../LibraryDialog.module.css';

export type PartDetailsProps = {
  /** Shows the results again, when the details are in their place. */
  onBack?: () => void;
  onClose: () => void;
  product: Product;
};

/** In bytes. */
const LARGE_FILE_SIZE = 2_000_000;

export const PartDetails: FunctionComponent<PartDetailsProps> = ({
  onBack,
  onClose,
  product,
}) => {
  const [part, setPart] = useState(product.parts[0]);
  const { error: sizeError, parts = product.parts } = usePartVariants(part);
  const [addError, setAddError] = useState<string>();
  const [isAdding, setIsAdding] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const downloadRef = useRef<AbortController>(undefined);

  const { fileSize, id, licence, pictureUrl = '', source } = part;
  const error = addError ?? sizeError;
  const name = getPartName(part);

  useEffect(() => {
    // The arrows still go through the results when they are used
    if (!document.activeElement?.matches('[type=radio]')) {
      addRef.current?.focus({ preventScroll: true });
    }
    return () => downloadRef.current?.abort();
  }, []);

  async function add(): Promise<void> {
    const download = new AbortController();
    downloadRef.current = download;
    setAddError(undefined);
    setIsAdding(true);

    try {
      await addPart(part, download.signal);
      onClose();
    } catch (reason) {
      if (!download.signal.aborted) {
        setAddError((reason as Error).message);
        setIsAdding(false);
      }
    }
  }

  return (
    <form
      aria-label={name}
      className={classes.details}
      onSubmit={(event) => {
        event.preventDefault();

        if (!isAdding) {
          void add();
        }
      }}
    >
      {onBack && (
        <button className={classes.plainButton} onClick={onBack} type="button">
          Back to the results
        </button>
      )}
      <ProjectPicture className={classes.largePicture} src={pictureUrl} />
      <h3>{name}</h3>
      <PartSizeFields onChange={setPart} part={part} parts={parts} />
      <dl className={classes.facts}>
        <dt>File</dt>
        <dd>STEP, {formatSize(fileSize)}</dd>
        <dt>Source</dt>
        <dd>
          <a href={getPartUrl(id)} rel="noopener noreferrer" target="_blank">
            {source === 'step.parts' ? source : `${source}, on step.parts`}
          </a>
        </dd>
        <dt>Licence</dt>
        <dd>
          <a href={LICENCES_URL} rel="noopener noreferrer" target="_blank">
            {licence}
          </a>
        </dd>
      </dl>
      {fileSize > LARGE_FILE_SIZE && (
        <p className={modalClasses.note}>
          {fileSize > MAX_FILE_SIZE
            ? 'This file is too large for the app.'
            : 'A large file: it takes a while to open, and weighs on the project.'}
        </p>
      )}
      {error && (
        <p className={modalClasses.error} role="alert">
          {error}
        </p>
      )}
      <div className={modalClasses.actions}>
        <button
          className={modalClasses.confirm}
          disabled={fileSize > MAX_FILE_SIZE}
          ref={addRef}
          type="submit"
        >
          {isAdding ? 'Adding…' : 'Add to the project'}
        </button>
      </div>
    </form>
  );
};
