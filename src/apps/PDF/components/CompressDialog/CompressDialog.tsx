import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { formatSize } from '@/apps/shared/utils/formatSize';
import { Select } from '@/platform/components/Select/Select';

import { getPageNumbers, saveCompressedFile } from '../../store/fileActions';
import {
  type CompressionSource,
  usePDFApp,
  usePDFState,
} from '../../store/PDFApp';
import { type CompressionSettings } from '../../types/Document';
import buttonClasses from '../button.module.css';
import { Dialog } from '../Dialog/Dialog';
import { CheckboxField } from '../Properties/components/CheckboxField';
import { ToolButton } from '../ToolButton';
import { ComparedPage } from './components/ComparedPage';
import classes from './CompressDialog.module.css';
import { useCompression } from './hooks/useCompression';
import { findLevel, LEVELS } from './levels';

export type CompressDialogProps = { source: CompressionSource };

/** Part of the size of the file, above which a copy is not worth it. */
const MAX_SIZE = 0.99;
const RESOLUTIONS = [300, 200, 150, 100, 72].map((dpi) => ({
  label: `${dpi} dpi`,
  value: String(dpi),
}));
const UNCHANGED = { label: 'As it is', value: String(Infinity) };

export const CompressDialog: FunctionComponent<CompressDialogProps> = ({
  source,
}) => {
  const app = usePDFApp();
  const isSigned = usePDFState(({ info }) => info?.isSigned);
  const pages = usePDFState((state) => state.pages);
  const [settings, setSettings] = useState(LEVELS[1].settings);
  const { engine, error, extras, isRunning, progress, result } = useCompression(
    source,
    settings,
  );
  const level = findLevel(settings);
  const quality = Math.round(settings.quality * 100);
  const { size } = source.file;
  const { size: newSize } = result?.file ?? source.file;
  const isLighter = newSize < size * MAX_SIZE;
  const isReady = !isRunning && !error;

  function change(changes: Partial<CompressionSettings>): void {
    setSettings((current) => ({ ...current, ...changes }));
  }

  return (
    <Dialog
      isSheet
      label="Compress"
      onClose={() => app.setState({ compression: undefined })}
    >
      <div className={classes.compress}>
        <header className={classes.header}>
          <h2>Compress</h2>
          <form method="dialog">
            <ToolButton icon="close" label="Close" type="submit" />
          </form>
        </header>
        {extras?.hasPictures !== false && (
          <>
            <div aria-label="Level" className={classes.row} role="radiogroup">
              {[...LEVELS, ...(level ? [] : [undefined])].map((item) => (
                <label key={item?.name}>
                  <input
                    checked={item === level}
                    name={`${app.htmlId}-level`}
                    onChange={() => item && setSettings(item.settings)}
                    type="radio"
                  />
                  {item?.name ?? 'Custom'}
                </label>
              ))}
            </div>
            <div className={classes.row}>
              <span aria-hidden className={classes.name}>
                Pictures
              </span>
              <Select
                label="Resolution of the pictures"
                onChange={(value) => change({ dpi: Number(value) })}
                options={[UNCHANGED, ...RESOLUTIONS]}
                value={String(settings.dpi)}
              />
              <label className={classes.quality}>
                Quality
                <input
                  max={95}
                  min={10}
                  onInput={({ currentTarget }) =>
                    change({ quality: Number(currentTarget.value) / 100 })
                  }
                  step={5}
                  type="range"
                  value={quality}
                />
                <output>{quality}%</output>
              </label>
            </div>
          </>
        )}
        {(extras?.hasMetadata || extras?.hasAttachments) && (
          <div className={classes.row}>
            <span aria-hidden className={classes.name}>
              Remove
            </span>
            {extras.hasMetadata && (
              <CheckboxField
                label="Metadata"
                onChange={(isMetadataRemoved) => change({ isMetadataRemoved })}
                value={settings.isMetadataRemoved}
              />
            )}
            {extras.hasAttachments && (
              <CheckboxField
                label="Attached files"
                onChange={(areAttachmentsRemoved) =>
                  change({ areAttachmentsRemoved })
                }
                value={settings.areAttachmentsRemoved}
              />
            )}
          </div>
        )}
        {extras?.hasPictures && (
          <ComparedPage engine={engine} result={result} />
        )}
        {isReady && result && result.differentPages.length > 0 && (
          <p className={classes.error}>
            The copy does not look the same on{' '}
            {getPageNumbers(
              pages,
              result.differentPages.map((index) => pages[index].id),
            )}
            .
          </p>
        )}
        {isSigned && (
          <p className={classes.note}>
            The signature of the document is not valid in the copy.
          </p>
        )}
        <div className={classes.row}>
          <p
            className={cn(classes.sizes, { [classes.error]: error })}
            role="status"
          >
            {error ?? formatSize(size)}
            {isRunning && (
              <>
                {' → '}
                <progress aria-label="Compressing" value={progress} />
              </>
            )}
            {isReady && isLighter && (
              <>
                {' → '}
                <strong>{formatSize(newSize)}</strong>
                {`, ${Math.round((1 - newSize / size) * 100)}% lighter`}
              </>
            )}
            {isReady && !isLighter && '. The copy would not be lighter.'}
          </p>
          {(isRunning || (isReady && isLighter)) && (
            <button
              className={cn(buttonClasses.button, buttonClasses.main)}
              disabled={isRunning}
              onClick={() => result && saveCompressedFile(app, result.file)}
              type="button"
            >
              Save a copy
            </button>
          )}
        </div>
      </div>
    </Dialog>
  );
};
