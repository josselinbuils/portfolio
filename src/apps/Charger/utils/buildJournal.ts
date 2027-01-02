import {
  type Charge,
  type ChargerState,
  type Entry,
  type Journal,
  type LogRecord,
  type Span,
} from '../interfaces';
import { describeCall } from './describeCall';
import { describeEvent } from './describeEvent';
import { readMeter } from './readMeter';

type Payload = Record<string, unknown>;

/** The charger can give the cause of a stop just after it. */
const AFTER_STOP_MS = 60_000;
const CALL = 2;
const CALL_ERROR = 4;
const MAX_CURRENT_KEY = 'G_MaxCurrent';

/** Puts each answer with its message, and finds the charges. */
export function buildJournal(records: LogRecord[]): Journal {
  const charges: Charge[] = [];
  const entries: Entry[] = [];
  const pending = new Map<
    string,
    { charge?: Charge; entry: Entry; payload: Payload }
  >();
  const silences: Span[] = [];
  const states: ChargerState[] = [];
  let charge: Charge | undefined;
  let maxCurrent: number | undefined;

  const sortedRecords = records
    .map((record, id) => ({ id, record }))
    // The events of the relay come from another file
    .sort((a, b) => a.record.time - b.record.time || a.id - b.id);

  for (const { id, record } of sortedRecords) {
    const { from, message, time } = record;

    if (!message) {
      if (record.silenceMs !== undefined) {
        silences.push({ end: time, start: time - record.silenceMs });
      }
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
        const answer = toPayload(message[2]);
        maxCurrent =
          readMaxCurrent(
            answer.status === 'Accepted'
              ? [call.payload]
              : answer.configurationKey,
          ) ?? maxCurrent;

        if (call.charge) {
          call.charge.transactionId = toNumber(answer.transactionId);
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
    pending.set(`${from} ${String(messageId)}`, { entry, payload });

    switch (action) {
      case 'BootNotification':
        // A charge does not survive a restart, even if the charger never tells that it is over
        if (charge) {
          const silence = silences.at(-1);
          Object.assign(charge, {
            end: silence?.end === time ? silence.start : time,
            reason: 'Reboot',
            status: 'lost',
          } satisfies Partial<Charge>);
          charge = undefined;
        }
        break;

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
          states: states.slice(-1),
          status: 'running',
        };
        charges.push(charge);
        pending.set(`${from} ${String(messageId)}`, { charge, entry, payload });
        break;

      case 'StatusNotification':
        // The connector 0 is the charger as a whole
        if (payload.connectorId !== 0) {
          const error =
            payload.errorCode === 'NoError'
              ? undefined
              : toText(payload.errorCode);
          const info = [payload.info, payload.vendorErrorCode]
            .filter((text) => typeof text === 'string' && text)
            .join(', ');
          const name = toText(payload.status) ?? 'Unknown';
          const lastState = states.at(-1);

          // The charger can repeat its state
          if (name !== lastState?.name || error !== lastState.error) {
            const lastCharge = charges.at(-1);
            const state: ChargerState = {
              ...(error && { error }),
              ...(info && { info }),
              name,
              time,
            };

            states.push(state);

            if (
              charge &&
              name === 'Preparing' &&
              charge.states.some((other) => other.name === 'Charging')
            ) {
              // It waits for another charge
              Object.assign(charge, { end: time, status: 'lost' });
              charge = undefined;
            }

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
            // A restart told it before
            end: stopped.end ?? time,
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
  const lastState = states.at(-1);

  if (charge && lastState?.name === 'Available') {
    Object.assign(charge, { end: lastState.time, status: 'lost' });
  }
  return {
    charges: charges.reverse(),
    entries: entries.reverse(),
    maxCurrent,
    silences,
    states,
  };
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

/** From the settings as the charger gives them. */
function readMaxCurrent(settings: unknown): number | undefined {
  if (!Array.isArray(settings)) {
    return;
  }
  const setting = settings
    .map(toPayload)
    .find(({ key }) => key === MAX_CURRENT_KEY);
  const value = Number.parseFloat(String(setting?.value));

  return value > 0 ? value : undefined;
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
