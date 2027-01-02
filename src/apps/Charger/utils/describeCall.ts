import { type Entry, type Metric } from '../interfaces';
import { describeState, describeStop } from './descriptions';
import { formatMetric, toLowerFirst } from './format';
import { readMeter } from './readMeter';

type CallDescription = Pick<
  Entry,
  'code' | 'detail' | 'kind' | 'level' | 'title'
>;

const METRICS: Metric[] = ['power', 'current', 'voltage', 'energy'];

/** Sums up an OCPP message. What it does not know is still there, with its content. */
export function describeCall(
  action: string,
  payload: Record<string, unknown>,
): CallDescription {
  return { code: action, ...describe(action, payload) };
}

function describe(
  action: string,
  payload: Record<string, unknown>,
): CallDescription {
  const text = (key: string) => {
    const { [key]: value = '' } = payload;
    return typeof value === 'string' ? value : JSON.stringify(value);
  };

  switch (action) {
    case 'BootNotification':
      return {
        detail: join(text('chargePointModel'), text('firmwareVersion')),
        kind: 'link',
        level: 'info',
        title: 'The charger introduces itself',
      };
    case 'ChangeConfiguration':
      return {
        detail: `${text('key')} = ${text('value')}`,
        kind: 'setting',
        level: 'info',
        title: 'Setting changed',
      };
    case 'GetConfiguration': {
      const { key } = payload;
      return {
        detail: Array.isArray(key) ? `${key.length} settings` : 'All of them',
        kind: 'setting',
        level: 'info',
        title: 'Settings read',
      };
    }
    case 'MeterValues': {
      const reading = readMeter(payload, 0);
      return {
        detail: join(
          ...METRICS.map((metric) => {
            const value = reading[metric];
            return value === undefined ? '' : formatMetric(metric, value);
          }),
        ),
        kind: 'reading',
        level: 'info',
        title: 'Readings',
      };
    }
    case 'StartTransaction':
      return {
        detail: `Meter at ${formatMetric('energy', Number(payload.meterStart))}`,
        kind: 'charge',
        level: 'info',
        title: 'Charge started',
      };
    case 'StatusNotification': {
      const { label, level } = describeState(text('status'));
      const hasError = payload.errorCode !== 'NoError';
      return {
        code: text('status'),
        detail: join(
          hasError ? text('errorCode') : '',
          // The charger can repeat its state there
          text('info') === text('status') ? '' : text('info'),
          text('vendorErrorCode'),
        ),
        kind: 'state',
        level: hasError ? 'critical' : level,
        title: label,
      };
    }
    case 'StopTransaction': {
      const reason =
        typeof payload.reason === 'string' ? payload.reason : undefined;
      const { label, level } = describeStop(reason);
      return {
        detail: join(
          reason ?? '',
          `Meter at ${formatMetric('energy', Number(payload.meterStop))}`,
        ),
        kind: 'charge',
        level,
        title: label.startsWith('Stopped')
          ? `Charge ${toLowerFirst(label)}`
          : `Charge stopped: ${toLowerFirst(label)}`,
      };
    }
    default:
      return { detail: '', kind: 'command', level: 'info', title: action };
  }
}

function join(...parts: string[]): string {
  return [...new Set(parts)].filter(Boolean).join(', ');
}
