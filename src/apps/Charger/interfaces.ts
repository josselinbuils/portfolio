export type Charge = {
  end?: number;
  id: number;
  /** In Wh, as the next one. */
  meterStart?: number;
  meterStop?: number;
  readings: Reading[];
  /** Undefined while it charges, or when the charger never told that it stopped. */
  reason?: string;
  start: number;
  /** What the charger went through, from the last state before the start to a little after the end. */
  states: ChargerState[];
  status: 'lost' | 'running' | 'stopped';
  transactionId?: number;
};

export type ChargerState = {
  error?: string;
  /** What the charger adds in its own words. */
  info?: string;
  name: string;
  time: number;
};

/** A message with its answer, or an event of the relay. */
export type Entry = {
  /** In the words of OCPP. */
  code?: string;
  detail: string;
  from: Sender;
  id: number;
  kind: Kind;
  level: Level;
  records: LogRecord[];
  time: number;
  title: string;
};

export type Journal = {
  /** The last one first, as the entries. */
  charges: Charge[];
  entries: Entry[];
  /** In A, as set in the charger. */
  maxCurrent?: number;
  /** When the charger said nothing, not even a heartbeat. */
  silences: Span[];
  /** The first one first. */
  states: ChargerState[];
};

export type Kind =
  'charge' | 'command' | 'link' | 'reading' | 'setting' | 'state' | 'visit';

export type Level = 'critical' | 'info' | 'warning';

export type LogAnswer = {
  /** Changes when the records have to be read again from the first one. */
  id: string;
  /** Includes the heartbeats, which are not in the records. */
  lastMessageTime?: number;
  now: number;
  records: LogRecord[];
};

/** Line of the logs of the relay that sits between the charger and its server. */
export type LogRecord = {
  from: Sender;
  /** In OCPP 1.6: [2, id, action, payload], [3, id, payload] or [4, id, code, description, details]. */
  message?: unknown[];
  /** How long the charger said nothing before. */
  silenceMs?: number;
  /** Written by the relay itself. */
  text?: string;
  time: number;
};

export type Metric = 'current' | 'energy' | 'power' | 'voltage';

/** In A, Wh, W and V. */
export type Reading = Partial<Record<Metric, number>> & { time: number };

export type Sender = 'charger' | 'relay' | 'server';

export type Span = { end: number; start: number };

/** What a color means, whatever shows it. */
export type Tone = 'bad' | 'good' | 'info' | 'muted' | 'warning';
