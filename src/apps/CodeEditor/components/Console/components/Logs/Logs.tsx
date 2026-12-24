import { faBomb } from '@fortawesome/free-solid-svg-icons/faBomb';
import cn from 'classnames';
import { type Ref } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type Log, LogLevel } from '../../Log';
import classes from './Logs.module.css';

export type LogsProps = {
  className?: string;
  logs: Log[];
  ref?: Ref<HTMLDivElement>;
};

export const Logs = ({ className: logsClassName, logs, ref }: LogsProps) => (
  <div className={cn(classes.logs, logsClassName)} ref={ref}>
    {logs.map(({ id, level, message, onClick }) => {
      const className = cn(classes.log, classes[level]);
      const content =
        level === LogLevel.Error ? (
          <>
            <span className={classes.errorMessage}>
              <FontAwesomeIcon icon={faBomb} /> {message[0]}
              {'\n'}
            </span>
            <span className={classes.errorStack}>
              {message.slice(1).map(String).join('\n')}
            </span>
          </>
        ) : (
          message.map((line, index) => (
            // Lines of a log never change once logged
            // oxlint-disable-next-line react/no-array-index-key
            <span key={index}>{line}</span>
          ))
        );

      return onClick ? (
        <button className={className} key={id} onClick={onClick} type="button">
          {content}
        </button>
      ) : (
        <div className={className} key={id}>
          {content}
        </div>
      );
    })}
  </div>
);
