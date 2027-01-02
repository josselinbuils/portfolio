/** What turns the wheels of a vehicle. */
export type Drivetrain = {
  /** Whether it changes up with the throttle open, the ignition being cut. */
  hasQuickShift?: boolean;
  /** Turns per minute, 0 for an electric motor. */
  idle: number;
  /** Turns per minute of a clutch that slips, to start as fast as possible. */
  launch: number;
  /** Turns per minute. */
  max: number;
  /** Turns per minute for a speed of 1 m/s, in each gear. */
  ratios: number[];
  /** Turns per minute and per second, without any load. */
  revving: { down: number; up: number };
  /** In seconds. */
  shiftTimes: { down: number; up: number };
};

export const HONDA_E_DRIVETRAIN: Drivetrain = {
  idle: 0,
  launch: 0,
  max: 11_920,
  ratios: [295],
  revving: { down: 0, up: 0 },
  shiftTimes: { down: 0, up: 0 },
};

/** Its dial reaches 7200 at 52, 88, 126, 162, 190 and 225 km/h. */
export const MAZDA_MX5_DRIVETRAIN: Drivetrain = {
  idle: 850,
  launch: 3300,
  max: 7200,
  ratios: [52, 88, 126, 162, 190, 225].map((top) => (7200 * 3.6) / top),
  revving: { down: 1800, up: 7000 },
  shiftTimes: { down: 0.36, up: 0.32 },
};

export const TRIUMPH_STREET_TRIPLE_DRIVETRAIN: Drivetrain = {
  hasQuickShift: true,
  idle: 1300,
  launch: 5500,
  max: 12_650,
  ratios: [429, 320, 257, 221, 203, 186],
  revving: { down: 7000, up: 20_000 },
  shiftTimes: { down: 0.18, up: 0.08 },
};

export const YAMAHA_XT500_DRIVETRAIN: Drivetrain = {
  idle: 1150,
  launch: 3000,
  max: 6500,
  ratios: [504, 333, 255, 196, 166],
  revving: { down: 2600, up: 6500 },
  shiftTimes: { down: 0.38, up: 0.36 },
};
