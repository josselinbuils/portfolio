import { faChevronLeft } from '@fortawesome/free-solid-svg-icons/faChevronLeft';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { formatSize } from '@/apps/shared/utils/formatSize';
import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';
import modalClasses from '@/platform/components/Modal/Modal.module.css';

import { usePartVariants } from '../../../../../hooks/usePartVariants';
import { addPart } from '../../../../../store/partActions';
import { type Product } from '../../../../../utils/partsLibrary/groupParts';
import { MAX_FILE_SIZE } from '../../../../../utils/partsLibrary/libraryClient';
import {
  getPartUrl,
  LICENCES_URL,
} from '../../../../../utils/partsLibrary/partCredit';
import {
  getPartName,
  getProductName,
  getProductNote,
} from '../../../../../utils/partsLibrary/partNames';
import { PartSizeFields } from '../../../../PartSizeFields/PartSizeFields';
import { ProjectPicture } from '../../../../ProjectDialogs/components/ProjectPicture';
import { useLaidPart } from '../hooks/useLaidPart';
import classes from '../LibraryDialog.module.css';
import { PartView } from './PartView/PartView';

export type PartDetailsProps = {
  onBack: () => void;
  onClose: () => void;
  product: Product;
  /** How many there are. */
  results: string;
};

/** In bytes. */
const LARGE_FILE_SIZE = 2_000_000;

/** Page of a part, in place of the results. */
export const PartDetails: FunctionComponent<PartDetailsProps> = ({
  onBack,
  onClose,
  product,
  results,
}) => {
  const [part, setPart] = useState(product.parts[0]);
  const laidPart = useLaidPart(part);
  const { error: sizeError, parts = product.parts } = usePartVariants(part);
  const [addError, setAddError] = useState<string>();
  const [isAdding, setIsAdding] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const downloadRef = useRef<AbortController>(undefined);

  const { fileSize, id, licence, pictureUrl = '', source } = part;
  const error = addError ?? sizeError;

  useEffect(() => {
    addRef.current?.focus({ preventScroll: true });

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
    <>
      <button
        className={classes.plainButton}
        onClick={onBack}
        title="Back to the results"
        type="button"
      >
        <FontAwesomeIcon icon={faChevronLeft} />
        {results}
      </button>
      <form
        aria-label={getPartName(part)}
        className={classes.page}
        onSubmit={(event) => {
          event.preventDefault();

          if (!isAdding) {
            void add();
          }
        }}
      >
        <PartView
          isOld={laidPart !== undefined && laidPart.id !== id}
          part={laidPart}
        >
          <ProjectPicture className={classes.largePicture} src={pictureUrl} />
        </PartView>
        <div className={classes.details}>
          <header>
            <h3>{getProductName(parts)}</h3>
            <p className={modalClasses.note}>{getProductNote([part])}</p>
          </header>
          <div className={classes.sizes}>
            <PartSizeFields
              facts={
                laidPart
                  ? [['Overall size', `${laidPart.size.join(' × ')} mm`]]
                  : []
              }
              onChange={setPart}
              part={part}
              parts={parts}
            />
          </div>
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
          <footer className={classes.footer}>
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
            <p className={modalClasses.note}>
              <a
                href={getPartUrl(id)}
                rel="noopener noreferrer"
                target="_blank"
              >
                {source === 'step.parts' ? source : `${source}, on step.parts`}
              </a>
              {' · '}
              <a href={LICENCES_URL} rel="noopener noreferrer" target="_blank">
                {licence}
              </a>
              {` · STEP, ${formatSize(fileSize)}`}
            </p>
          </footer>
        </div>
      </form>
    </>
  );
};
