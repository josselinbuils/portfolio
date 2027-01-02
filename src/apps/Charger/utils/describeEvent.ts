import { type Entry, type LogRecord } from '../interfaces';
import { formatDuration } from './format';

type EventDescription = Pick<Entry, 'detail' | 'kind' | 'level' | 'title'>;

/** Sums up what the relay says itself. Its first version wrote in French. */
export function describeEvent({
  silenceMs,
  text = '',
}: LogRecord): EventDescription {
  if (silenceMs !== undefined) {
    return {
      detail: 'No message, not even a heartbeat',
      kind: 'link',
      level: 'warning',
      title: `The charger was silent for ${formatDuration(silenceMs)}`,
    };
  }
  if (/^(Connection refused|Connexion refusee)/.test(text)) {
    return {
      detail: text.replace(/^[^:]+: ?/, ''),
      kind: 'visit',
      level: 'info',
      title: 'Visit refused',
    };
  }
  const [title, ...details] = text.split(': ');

  return {
    detail: details.join(': '),
    kind: 'link',
    level: /closed|unreachable|could not|unreadable/i.test(title)
      ? 'warning'
      : 'info',
    title,
  };
}
