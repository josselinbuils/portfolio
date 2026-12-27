import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useMemo } from 'preact/hooks';

import { useBriefly } from '../hooks/useBriefly';
import { usePDFApp, usePDFState } from '../store/PDFApp';
import { followLink } from '../store/viewActions';
import classes from './StatusNotice.module.css';
import { ToolButton } from './ToolButton';

/** For an error, or something to click. */
const LONG_MS = 12_000;
const MS_PER_LETTER = 60;
const SHORT_MS = 4000;

/** What the app has to say, for a few seconds. */
export const StatusNotice: FunctionComponent = () => {
  const app = usePDFApp();
  const bottomInset = usePDFState((state) => state.bottomInset);
  const hint = usePDFState((state) => state.hint);
  const lastMessage = usePDFState((state) => state.message);
  const typingHistory = usePDFState(({ typing }) => typing?.history);
  const typingText = usePDFState(
    ({ typing }) =>
      typing?.edit.notice ??
      (typing?.edit.canBreak ? 'Shift+Enter starts a new line.' : undefined),
  );
  /** Told again for each text, and when it changes while a text is typed. */
  const lastNotice = useMemo(
    () => (typingHistory && typingText ? { text: typingText } : undefined),
    [typingHistory, typingText],
  );
  const isLong =
    lastMessage?.isError === true || lastMessage?.url !== undefined;
  const message = useBriefly(
    lastMessage,
    isLong ? LONG_MS : getReadingTime(lastMessage?.text),
  );
  const notice = useBriefly(lastNotice, getReadingTime(typingText));
  const isOnMessage = !hint && message !== undefined;
  const text = hint ?? message?.text ?? notice?.text;

  return (
    <div className={classes.statusNotice} style={{ marginBottom: bottomInset }}>
      <div className={cn({ [classes.notice]: text })}>
        <span
          className={cn({ [classes.error]: isOnMessage && message.isError })}
          role="status"
        >
          {text}
        </span>
        {isOnMessage && message.url && (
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
        {isOnMessage && isLong && (
          <ToolButton
            className={classes.close}
            icon="close"
            label="Close"
            onClick={() => app.setState({ message: undefined })}
          />
        )}
      </div>
    </div>
  );
};

function getReadingTime(text = ''): number {
  return Math.max(SHORT_MS, text.length * MS_PER_LETTER);
}
