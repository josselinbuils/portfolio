import { Fragment, type JSX } from 'preact';

import { createGUID } from '@/platform/utils/createGUID';

import { type LogValue } from '../../../utils/describeLog';
import { highlightCode } from '../../../utils/highlightCode/highlightCode';
import { type SandboxLog } from '../../../utils/sandbox/interfaces';
import { Shortcut } from '../../Shortcut/Shortcut';
import { type Log, LogLevel } from '../Log';

export function createLog(log: SandboxLog): Log {
  return log.type === 'error'
    ? {
        fileName: log.fileName,
        id: createGUID(),
        level: LogLevel.Error,
        message: log.message.split('\n'),
      }
    : {
        id: createGUID(),
        level: LogLevel.Info,
        message: log.values.map(prettify),
      };
}

function prettify(value: LogValue): JSX.Element {
  if (typeof value === 'string') {
    return (
      <>
        {value.split(/\[\[([^\]]+)]]/).map((part, index) =>
          index % 2 === 0 ? (
            // Parts of a static string, never reordered
            // oxlint-disable-next-line react/no-array-index-key
            <span key={index}>{part}</span>
          ) : (
            // oxlint-disable-next-line react/no-array-index-key
            <Shortcut key={index} keys={part.split('+')} />
          ),
        )}
      </>
    );
  }
  if (Array.isArray(value)) {
    return (
      <>
        [
        {value.map((item, index) => (
          // Items of a logged array, never reordered
          // oxlint-disable-next-line react/no-array-index-key
          <Fragment key={index}>
            {index > 0 && ', '}
            {prettify(item)}
          </Fragment>
        ))}
        ]
      </>
    );
  }
  return 'code' in value ? (
    highlightCode(value.code, 'javascript', 'react')
  ) : (
    <>{value.text}</>
  );
}
