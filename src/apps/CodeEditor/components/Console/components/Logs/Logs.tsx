import { faBomb } from '@fortawesome/free-solid-svg-icons/faBomb';
import cn from 'classnames';
import { type Ref } from 'preact';

import { FontAwesomeIcon } from '@/platform/components/FontAwesomeIcon/FontAwesomeIcon';

import { type CodePosition } from '../../../../interfaces/CodePosition';
import { type Log, LogLevel } from '../../Log';
import { ErrorLine } from './components/ErrorLine';
import classes from './Logs.module.css';

export type LogsProps = {
  className?: string;
  logs: Log[];
  onShowPosition: (position: CodePosition) => void;
  /** Displayed as long as there is no log. */
  placeholder?: string;
  ref?: Ref<HTMLDivElement>;
};

export const Logs = ({
  className,
  logs,
  onShowPosition,
  placeholder,
  ref,
}: LogsProps) => (
  <div className={cn(classes.logs, className)} ref={ref}>
    {logs.length === 0 && placeholder && (
      <div className={cn(classes.log, classes.placeholder)}>{placeholder}</div>
    )}
    {logs.map((log) => (
      <div className={cn(classes.log, classes[log.level])} key={log.id}>
        {log.level === LogLevel.Error ? (
          <>
            <FontAwesomeIcon icon={faBomb} /> {log.message[0]}
            <div className={classes.errorStack}>
              {log.message.slice(1).map((line, index) => (
                <ErrorLine
                  fileName={log.fileName}
                  // Lines of a log never change once logged
                  // oxlint-disable-next-line react/no-array-index-key
                  key={index}
                  line={line}
                  onShowPosition={onShowPosition}
                />
              ))}
            </div>
          </>
        ) : (
          log.message.map((line, index) => (
            // Lines of a log never change once logged
            // oxlint-disable-next-line react/no-array-index-key
            <span key={index}>
              {index > 0 && ' '}
              {line}
            </span>
          ))
        )}
      </div>
    ))}
  </div>
);
