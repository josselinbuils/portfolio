import { type Metric, type Reading } from '../interfaces';

type SampledValue = {
  measurand?: string;
  phase?: string;
  unit?: string;
  value?: unknown;
};

/** The first one is what OCPP assumes when the charger does not tell. */
const MEASURANDS: Record<string, Metric | undefined> = {
  'Current.Import': 'current',
  'Energy.Active.Import.Register': 'energy',
  'Power.Active.Import': 'power',
  Voltage: 'voltage',
};
const DEFAULT_MEASURAND = 'Energy.Active.Import.Register';
/** The charger is on a single phase, but may name it. */
const PHASES = [undefined, 'L1', 'L1-N'];

/** Last values of a MeterValues message. */
export function readMeter(
  { meterValue }: Record<string, unknown>,
  time: number,
): Reading {
  const reading: Reading = { time };

  for (const meter of toList<{ sampledValue?: unknown }>(meterValue)) {
    for (const sample of toList<SampledValue>(meter.sampledValue)) {
      const { measurand = DEFAULT_MEASURAND, phase, unit, value } = sample;
      const metric = MEASURANDS[measurand];
      const amount = Number.parseFloat(String(value));

      if (metric && PHASES.includes(phase) && !Number.isNaN(amount)) {
        reading[metric] = unit?.startsWith('k') ? amount * 1000 : amount;
      }
    }
  }
  const { current, voltage } = reading;

  // The charger may leave it out
  if (
    reading.power === undefined &&
    current !== undefined &&
    voltage !== undefined
  ) {
    reading.power = current * voltage;
  }
  return reading;
}

/** Nothing tells that the charger follows the protocol. */
function toList<Item extends object>(value: unknown): Item[] {
  return Array.isArray(value)
    ? (value as unknown[]).filter(
        (item): item is Item => typeof item === 'object' && item !== null,
      )
    : [];
}
