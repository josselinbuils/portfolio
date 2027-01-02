import { type Kind, type Level, type Sender, type Tone } from '../interfaces';

type Description = { label: string; level: Level; meaning: string };

export const KINDS: Record<Kind, string> = {
  charge: 'Starts and stops',
  state: 'States',
  // oxlint-disable-next-line perfectionist/sort-objects -- In the order of the filters
  reading: 'Readings',
  setting: 'Settings',
  // oxlint-disable-next-line perfectionist/sort-objects -- In the order of the filters
  command: 'Commands',
  link: 'Connection',
  visit: 'Refused visits',
};

export const LEVEL_TONES: Record<Level, Tone | undefined> = {
  critical: 'bad',
  info: undefined,
  warning: 'warning',
};

export const SENDERS: Record<Sender, string> = {
  charger: 'Charger',
  relay: 'Relay',
  server: 'Wellborne',
};

/** Errors of OCPP 1.6, except the ones that cannot stop a charge. */
const ERRORS: Record<string, { label: string; meaning: string }> = {
  ConnectorLockFailure: {
    label: 'Cable not locked',
    meaning: 'The charger could not lock the cable, or unlock it.',
  },
  EVCommunicationError: {
    label: 'Signal of the car lost',
    meaning:
      'The charger and the car no longer understood each other. Suspect the cable or the socket.',
  },
  GroundFailure: {
    label: 'Earth fault',
    meaning: 'The charger detected a leak of current, or a bad earth.',
  },
  HighTemperature: {
    label: 'Too hot',
    meaning: 'The charger was too hot to go on.',
  },
  InternalError: {
    label: 'Fault inside the charger',
    meaning: 'The charger reports that one of its own parts failed.',
  },
  OverCurrentFailure: {
    label: 'Too much current',
    meaning: 'The car took more current than the charger allows.',
  },
  OverVoltage: {
    label: 'Voltage too high',
    meaning: 'The grid gave more than the charger accepts.',
  },
  PowerMeterFailure: {
    label: 'Meter not read',
    meaning: 'The charger could not read its power meter.',
  },
  PowerSwitchFailure: {
    label: 'Power relay failed',
    meaning: 'The part of the charger that switches the power failed.',
  },
  UnderVoltage: {
    label: 'Voltage too low',
    meaning: 'The grid gave less than the charger needs.',
  },
};

/** States of OCPP 1.6. */
const STATES: Record<string, Description> = {
  Available: {
    label: 'Ready',
    level: 'info',
    meaning: 'No cable is plugged in.',
  },
  Charging: {
    label: 'Charging',
    level: 'info',
    meaning: 'The car is taking power.',
  },
  Faulted: {
    label: 'Fault',
    level: 'critical',
    meaning: 'The charger reports a fault and cannot charge.',
  },
  Finishing: {
    label: 'Charge over',
    level: 'info',
    meaning: 'The cable is still plugged in.',
  },
  Preparing: {
    label: 'Plugged in',
    level: 'info',
    meaning: 'No charge has started.',
  },
  Reserved: { label: 'Reserved', level: 'info', meaning: '' },
  SuspendedEV: {
    label: 'Paused by the car',
    level: 'warning',
    meaning: 'The charger offers power, but the car does not take it.',
  },
  SuspendedEVSE: {
    label: 'Paused by the charger',
    level: 'warning',
    meaning: 'The charger offers no power to the car.',
  },
  Unavailable: {
    label: 'Out of service',
    level: 'warning',
    meaning: 'The charger refuses to charge.',
  },
};

/** Reasons of OCPP 1.6. */
const STOP_REASONS: Record<string, Description> = {
  DeAuthorized: {
    label: 'Not authorized',
    level: 'warning',
    meaning: 'The server refused the badge or the account.',
  },
  EmergencyStop: {
    label: 'Emergency stop',
    level: 'critical',
    meaning: 'The emergency stop was used.',
  },
  EVDisconnected: {
    label: 'Car unplugged',
    level: 'info',
    meaning:
      'The charger no longer detects the car. If nobody unplugged it, suspect the cable or the socket.',
  },
  HardReset: {
    label: 'Restart asked by the server',
    level: 'warning',
    meaning: 'The server asked the charger for a hard reset.',
  },
  Local: {
    label: 'Stopped at the charger',
    level: 'info',
    meaning: 'On request at the charger, such as with a badge.',
  },
  Other: {
    label: 'Other reason',
    level: 'warning',
    meaning: 'The charger gives no precise reason: see what it said before.',
  },
  PowerLoss: {
    label: 'Power loss',
    level: 'critical',
    meaning: 'The charger lost its supply: see the breaker and the meter.',
  },
  Reboot: {
    label: 'Charger restarted',
    level: 'critical',
    meaning: 'The charger restarted by itself.',
  },
  Remote: {
    label: 'Stopped remotely',
    level: 'info',
    meaning: 'From the mobile app or by the server.',
  },
  SoftReset: {
    label: 'Restart asked by the server',
    level: 'warning',
    meaning: 'The server asked the charger for a soft reset.',
  },
  UnlockCommand: {
    label: 'Cable unlocked remotely',
    level: 'info',
    meaning: 'The server asked to unlock the cable.',
  },
};

export function describeError(code: string): {
  label: string;
  meaning: string;
} {
  return (
    ERRORS[code] ?? {
      label: code === 'OtherError' ? 'Unnamed fault' : code,
      meaning: 'The charger reports a fault.',
    }
  );
}

export function describeState(name: string): Description {
  return STATES[name] ?? { label: name, level: 'info', meaning: '' };
}

/** The charger may leave out the reason when it is Local. */
export function describeStop(reason: string | undefined): Description {
  if (reason === undefined) {
    return {
      label: 'No reason given',
      level: 'warning',
      meaning:
        'In OCPP, no reason should mean that it was stopped at the charger.',
    };
  }
  return (
    STOP_REASONS[reason] ?? { label: reason, level: 'warning', meaning: '' }
  );
}
