import { type LogRecord } from '../interfaces';

const EVENT_REGEX = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d),(\d{3}) (.+)$/;

/** Of the file that sums up everything: only what the relay says itself, as the messages are in their own files. */
export function parseEvent(
  line: string,
  timeZone: string,
): LogRecord | undefined {
  const [, day, hour, milliseconds, text] = EVENT_REGEX.exec(line) ?? [];

  if (!text || /^\[(charger|server)\]/.test(text)) {
    return;
  }
  return {
    from: 'relay',
    text: text.replace(/^=== /, ''),
    time: Temporal.PlainDateTime.from(
      `${day}T${hour}.${milliseconds}`,
    ).toZonedDateTime(timeZone).epochMilliseconds,
  };
}

/** One that cannot be read must not hide the others. */
export function parseMessage(line: string): LogRecord | undefined {
  try {
    const { from, msg, time } = JSON.parse(line) as Record<string, unknown>;

    if (
      (from === 'charger' || from === 'server') &&
      typeof time === 'string' &&
      !Number.isNaN(Date.parse(time))
    ) {
      return {
        from,
        ...(Array.isArray(msg) ? { message: msg } : { text: 'Unreadable' }),
        time: Date.parse(time),
      };
    }
  } catch {
    // Cut by a crash of the relay
  }
}
