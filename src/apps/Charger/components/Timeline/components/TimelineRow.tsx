import { type FunctionComponent } from 'preact';
import { useState } from 'preact/hooks';

import { type Entry } from '../../../interfaces';
import { SENDERS } from '../../../utils/descriptions';
import { formatTime } from '../../../utils/format';
import { JsonCode } from '../../JsonCode/JsonCode';
import { LevelIcon } from '../../LevelIcon/LevelIcon';
import classes from './TimelineRow.module.css';

export const TimelineRow: FunctionComponent<{ entry: Entry }> = ({
  entry: { detail, from, level, records, time, title },
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const messages = records.filter(({ message }) => message);
  const summary = (
    <>
      <time dateTime={new Date(time).toISOString()}>{formatTime(time)}</time>
      <span className={classes.sender}>{SENDERS[from]}</span>
      <span className={classes.text}>
        <LevelIcon level={level} /> <strong>{title}</strong>{' '}
        <span>{detail}</span>
      </span>
    </>
  );

  return (
    <li className={classes.row}>
      {messages.length > 0 ? (
        <details
          onToggle={({ currentTarget }) => setIsOpen(currentTarget.open)}
        >
          <summary>{summary}</summary>
          {isOpen &&
            messages.map((record) => (
              <div className={classes.message} key={record.from}>
                {SENDERS[record.from]}
                {record.time > time && `, ${record.time - time} ms later`}
                <JsonCode value={record.message} />
              </div>
            ))}
        </details>
      ) : (
        <div className={classes.event}>{summary}</div>
      )}
    </li>
  );
};
