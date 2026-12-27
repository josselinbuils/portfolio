import cn from 'classnames';
import { type FunctionComponent } from 'preact';

import { type PDFState, usePDFApp, usePDFState } from '../../store/PDFApp';
import { followLink } from '../../store/viewActions';
import { hasChanges } from '../../utils/hasChanges';
import { PageField } from '../Toolbar/components/PageField';
import { ZoomField } from '../Toolbar/components/ZoomField';
import { formatPageSize } from './helpers/formatPageSize';
import classes from './StatusBar.module.css';

/** Part of a page that a picture covers when it was scanned. */
const SCAN_COVER = 0.7;

export const StatusBar: FunctionComponent = () => {
  const app = usePDFApp();
  const canBreak = usePDFState(({ typing }) => typing?.edit.canBreak === true);
  const fontName = usePDFState(
    ({ textLook, typing }) =>
      typing?.edit.fontName ??
      (textLook && 'fontName' in textLook ? textLook.fontName : undefined),
  );
  const hint = usePDFState((state) => state.hint);
  const isScan = usePDFState(isScanned);
  const message = usePDFState((state) => state.message);
  const name = usePDFState(
    (state) => `${state.file.name}${hasChanges(state) ? ' •' : ''}`,
  );
  const notice = usePDFState(({ typing }) => typing?.edit.notice);
  const page = usePDFState(({ currentIndex, pages, status }) =>
    status === 'open' ? pages.at(currentIndex) : undefined,
  );
  const text =
    hint ??
    notice ??
    message?.text ??
    (canBreak ? 'Shift+Enter starts a new line.' : undefined) ??
    (isScan ? 'Scanned page: the text is a picture.' : undefined);

  return (
    <footer className={classes.statusBar}>
      <span className={classes.name}>{name}</span>
      <span
        className={cn(classes.message, {
          [classes.error]: message?.isError && text === message.text,
        })}
        role="status"
      >
        {text}
      </span>
      {message?.url && (
        <button
          className={classes.open}
          onClick={() =>
            message.url &&
            followLink(app, { type: 'address', url: message.url })
          }
          type="button"
        >
          Open
        </button>
      )}
      {fontName && <span className={classes.font}>{fontName}</span>}
      {page && <span className={classes.size}>{formatPageSize(page)}</span>}
      {page && (
        <span className={classes.fields}>
          <PageField />
          <ZoomField />
        </span>
      )}
    </footer>
  );
};

function isScanned({ contents, currentIndex, pages }: PDFState): boolean {
  const page = pages.at(currentIndex);
  const content = page && contents[page.id];

  return (
    page !== undefined &&
    content !== undefined &&
    content.lines.length === 0 &&
    content.objects.some(
      ({ frame, type }) =>
        type === 'picture' &&
        frame.width * frame.height > SCAN_COVER * page.width * page.height,
    )
  );
}
