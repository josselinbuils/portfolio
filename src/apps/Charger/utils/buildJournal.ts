import {
  type Charge,
  type ChargerState,
  type Entry,
  type Journal,
  type LogRecord,
} from '../interfaces';
import { describeCall } from './describeCall';
import { describeEvent } from './describeEvent';
import { readMeter } from './readMeter';

type Payload = Record<string, unknown>;

/** The charger can give the cause of a stop just after it. */
const AFTER_STOP_MS = 60_000;
const CALL = 2;
const CALL_ERROR = 4;

/** Puts each answer with its message, and finds the charges. */
export function buildJournal(records: LogRecord[]): Journal {
  const charges: Charge[] = [];
  const entries: Entry[] = [];
  const pending = new Map<string, { charge?: Charge; entry: Entry }>();
  let charge: Charge | undefined;
  let state: ChargerState | undefined;

  const sortedRecords = records
    .map((record, id) => ({ id, record }))
    // The events of the relay come from another file
    .sort((a, b) => a.record.time - b.record.time || a.id - b.id);

  for (const { id, record } of sortedRecords) {
    const { from, message, time } = record;

    if (!message) {
      entries.push({
        from,
        id,
        records: [record],
        time,
        ...describeEvent(record),
      });
      continue;
    }
    const [type, messageId] = message;

    if (type !== CALL) {
      const key = `${from === 'charger' ? 'server' : 'charger'} ${String(messageId)}`;
      const call = pending.get(key);

      if (call) {
        pending.delete(key);
        addAnswer(call.entry, record);

        if (call.charge) {
          const { transactionId } = toPayload(message[2]);
          call.charge.transactionId = toNumber(transactionId);
        }
      }
      continue;
    }
    const action = String(message[2]);
    const payload = toPayload(message[3]);
    const entry: Entry = {
      from,
      id,
      records: [record],
      time,
      ...describeCall(action, payload),
    };

    entries.push(entry);
    pending.set(`${from} ${String(messageId)}`, { entry });

    switch (action) {
      case 'MeterValues':
        charge?.readings.push(readMeter(payload, time));
        break;

      case 'StartTransaction':
        if (charge) {
          Object.assign(charge, { end: time, status: 'lost' });
        }
        charge = {
          id,
          meterStart: toNumber(payload.meterStart),
          readings: [],
          start: time,
          states: state ? [state] : [],
          status: 'running',
        };
        charges.push(charge);
        pending.set(`${from} ${String(messageId)}`, { charge, entry });
        break;

      case 'StatusNotification':
        // The connector 0 is the charger as a whole
        if (payload.connectorId !== 0) {
          const error =
            payload.errorCode === 'NoError'
              ? undefined
              : toText(payload.errorCode);
          const name = toText(payload.status) ?? 'Unknown';

          // The charger can repeat its state
          if (name !== state?.name || error !== state.error) {
            const lastCharge = charges.at(-1);
            state = { ...(error && { error }), name, time };

            if (
              lastCharge &&
              time - (lastCharge.end ?? time) <= AFTER_STOP_MS
            ) {
              lastCharge.states.push(state);
            }
          }
        }
        break;

      case 'StopTransaction': {
        const transactionId = toNumber(payload.transactionId);
        const stopped =
          charges.findLast(
            (other) =>
              other.status !== 'stopped' &&
              other.transactionId === transactionId,
          ) ?? charge;

        if (stopped) {
          Object.assign(stopped, {
            end: time,
            meterStop: toNumber(payload.meterStop),
            reason: toText(payload.reason),
            status: 'stopped',
          } satisfies Partial<Charge>);
        }
        if (stopped === charge) {
          charge = undefined;
        }
      }
    }
  }

  // The cable cannot be unplugged during a charge
  if (charge && state?.name === 'Available') {
    Object.assign(charge, { end: state.time, status: 'lost' });
  }
  return { charges: charges.reverse(), entries: entries.reverse(), state };
}

function addAnswer(entry: Entry, record: LogRecord): void {
  const [type, , content, description] = record.message ?? [];
  const { status } = toPayload(content);

  entry.records.push(record);

  if (type === CALL_ERROR) {
    const reasons = [content, description].filter(Boolean).map(String);
    entry.detail = [entry.detail, `Refused: ${reasons.join(', ')}`]
      .filter(Boolean)
      .join(', ');
    entry.level = 'warning';
  } else if (typeof status === 'string') {
    entry.detail = [entry.detail, status].filter(Boolean).join(', ');

    if (!['Accepted', 'RebootRequired', 'Scheduled'].includes(status)) {
      entry.level = 'warning';
    }
  }
}

function toNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

function toPayload(value: unknown): Payload {
  return typeof value === 'object' && value !== null ? (value as Payload) : {};
}

function toText(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
