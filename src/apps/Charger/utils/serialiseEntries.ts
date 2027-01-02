import { type Entry } from '../interfaces';

/** One line for each message, as in the files of the relay, from the first one. */
export function serialiseEntries(entries: Entry[]): string {
  return entries
    .flatMap(({ records, title }) =>
      records.map(({ from, message, text = title, time }) => ({
        from,
        ...(message ? { msg: message } : { text }),
        time,
      })),
    )
    .sort((a, b) => a.time - b.time)
    .map(
      ({ time, ...content }) =>
        `${JSON.stringify({ time: new Date(time).toISOString(), ...content })}\n`,
    )
    .join('');
}
