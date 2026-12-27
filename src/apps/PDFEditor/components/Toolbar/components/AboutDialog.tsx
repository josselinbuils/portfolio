import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';
import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { Dialog } from '../../Dialog/Dialog';
import { ToolButton } from '../../ToolButton';
import classes from './AboutDialog.module.css';

export type AboutDialogProps = { onClose: () => void };

const SEPARATOR = '-'.repeat(71);

export const AboutDialog: FunctionComponent<AboutDialogProps> = ({
  onClose,
}) => {
  const [licenses, setLicenses] = useState('Loading…');

  async function loadLicenses(): Promise<void> {
    try {
      const [engine, fonts] = await Promise.all([
        import('../../../licenses.txt?raw'),
        import('../../../engine/edit/fonts/files/LICENSE.txt?raw'),
      ]);
      setLicenses(
        `${engine.default}\n${SEPARATOR}\nLiberation fonts\n\n${fonts.default}`,
      );
    } catch {
      setLicenses('The licenses could not be loaded.');
    }
  }

  return (
    <Dialog label="About PDFEditor" onClose={onClose}>
      <header className={classes.header}>
        <h2>PDFEditor</h2>
        <form method="dialog">
          <ToolButton icon={faXmark} label="Close" type="submit" />
        </form>
      </header>
      <p>
        A PDF editor. Everything runs in your browser: your files are not sent
        anywhere.
      </p>
      <p>
        The pages are read, drawn and written by{' '}
        <Link url="https://pdfium.googlesource.com/pdfium">PDFium</Link>, in its
        version by{' '}
        <Link url="https://github.com/embedpdf/runtime">EmbedPDF</Link>, under
        the Apache License 2.0. The letters missing from the fonts of a file
        come from the{' '}
        <Link url="https://github.com/liberationfonts/liberation-fonts">
          Liberation fonts
        </Link>
        , under the SIL Open Font License 1.1.
      </p>
      <p>
        The text of the scanned pages is recognized by{' '}
        <Link url="https://github.com/tesseract-ocr/tesseract">Tesseract</Link>,
        in its version by{' '}
        <Link url="https://github.com/naptha/tesseract.js-core">
          Tesseract.js
        </Link>
        , under the Apache License 2.0. It is downloaded the first time, from
        jsDelivr.
      </p>
      <details onToggle={() => void loadLicenses()}>
        <summary>Full text of the licenses</summary>
        <pre className={classes.licenses}>{licenses}</pre>
      </details>
    </Dialog>
  );
};

const Link: FunctionComponent<{ url: string }> = ({ children, url }) => (
  <a href={url} rel="noopener noreferrer" target="_blank">
    {children}
  </a>
);
