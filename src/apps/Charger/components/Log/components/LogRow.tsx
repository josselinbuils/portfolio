import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type Entry } from '../../../interfaces';
import { LEVEL_TONES, SENDERS } from '../../../utils/descriptions';
import { formatTime } from '../../../utils/format';
import { Icon } from '../../Icon/Icon';
import { JsonCode } from '../../JsonCode/JsonCode';
import classes from './LogRow.module.css';

/** The download has the others. */
const SHOWN_MAX_COUNT = 10;

/** The same ones in a row are together, the last one first. */
export const LogRow: FunctionComponent<{ entries: Entry[] }> = ({
  entries,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [{ code, detail, from, level, time, title }] = entries;
  const tone = LEVEL_TONES[level];
  const hasMessages = entries.some(({ records }) =>
    records.some(({ message }) => message),
  );
  const summary = (
    <>
      <time dateTime={new Date(time).toISOString()}>{formatTime(time)}</time>
      <span className={classes.text}>
        <strong data-tone={tone}>
          {tone && <Icon name="warning" />}
          {title}
        </strong>
        <span>{detail}</span>
        {entries.length > 1 && (
          <span className={classes.count}>{entries.length} times</span>
        )}
      </span>
      <span className={classes.code}>{code ?? SENDERS[from]}</span>
    </>
  );

  return (
    <li className={classes.row}>
      {hasMessages ? (
        <details
          onToggle={({ currentTarget }) => setIsOpen(currentTarget.open)}
        >
          <summary>{summary}</summary>
          {isOpen && (
            <div className={classes.messages}>
              {entries.slice(0, SHOWN_MAX_COUNT).flatMap((entry) =>
                entry.records.map((record) => (
                  <div key={`${entry.id} ${record.from}`}>
                    {SENDERS[record.from]} at {formatTime(record.time)}
                    <JsonCode value={record.message} />
                  </div>
                )),
              )}
              {entries.length > SHOWN_MAX_COUNT && (
                <p>
                  The download has the {entries.length - SHOWN_MAX_COUNT} older
                  ones.
                </p>
              )}
            </div>
          )}
        </details>
      ) : (
        <div className={classes.event}>{summary}</div>
      )}
    </li>
  );
};
