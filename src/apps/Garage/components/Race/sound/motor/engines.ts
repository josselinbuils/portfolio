import { type ListenerFigures } from './helpers/Listener';

/** In Hz. */
export type Band = { from: number; gain: number; to: number };

export type EngineFigures = {
  /** In mm. */
  bore: number;
  compression: number;
  exhaust: Pipe[];
  /** When each cylinder fires, in cycles of two turns. */
  firing: number[];
  /** Turns per minute. */
  idle: number;
  /** Of what turns, in kg.m². */
  inertia: number;
  intake: Pipe[];
  /** How much it is raised at low speed: 0 leaves it as it is, 1 doubles it when the speed halves. */
  levelling: number;
  /** Turns per minute that it never goes over. */
  limit?: number;
  modes: Mode[];
  /** Of each part compared to the others. */
  noise: {
    /** Of the gas in the valves. */
    hiss: number;
    /** Of the combustion, through the metal. */
    knock: number;
    /** How often something burns in the exhaust when it slows down. */
    pops: number;
    /** Of all the parts that turn. */
    rattle: number;
    /** Of the gas that leaves the pipes. */
    rush: number;
    /** Of the valves that close. */
    ticks: number;
  };
  /** Of each cylinder compared to the mean one. */
  spread: number[];
  /** In mm. */
  stroke: number;
  /** In cm². */
  throttle: { closed: number; open: number };
  /**
   * In cm², then in degrees: before and after the low point for the exhaust
   * that opens and the intake that closes, and around the high point.
   */
  valves: {
    exhaustArea: number;
    exhaustCloses: number;
    exhaustOpens: number;
    intakeArea: number;
    intakeCloses: number;
    intakeOpens: number;
  };
  /** How much the heat changes from one cycle to the next one. */
  variation: { full: number; idle: number; slowing: number };
  /** Of the gears of the crankshaft. */
  whine: { gain: number; teeth: number };
} & ListenerFigures;

/** In Hz, then how long it rings, then its gain. */
export type Mode = [frequency: number, sharpness: number, gain: number];

export type MotorFigures = ListenerFigures & {
  /** What the inverter adds on both sides of its own frequency, in Hz. */
  carrier: { frequency: number; gain: number; polePairs: number };
  modes: Mode[];
  /** Of the gears. */
  rattle: number;
  /**
   * Turns of the tone for one of the shaft, then its gain, then how much of it
   * follows the load.
   */
  tones: [order: number, gain: number, loadShare: number][];
};

/**
 * In metres and in millimetres. A node is a "valve" or a "throttle" followed by
 * its number, the "mouth" which is open to the air, or any other name for a
 * joint. The share is the one of the highs that go through, and the gain what
 * is left of a wave at the end.
 */
export type Pipe = [
  from: string,
  to: string,
  length: number,
  diameter: number,
  share?: number,
  gain?: number,
];

export const YAMAHA_XT500: EngineFigures = {
  bore: 87,
  compression: 9,
  exhaust: [
    ['valve0', 'a', 0.95, 36, 0.8, 0.985],
    ['a', 'b', 0.214, 141, 0.605, 0.99],
    ['b', 'c', 0.113, 43.2, 0.95, 0.99],
    ['c', 'd', 0.215, 95.8, 0.808, 0.99],
    ['d', 'mouth', 0.139, 39, 0.95, 0.853],
  ],
  firing: [0],
  idle: 1150,
  inertia: 0.06,
  intake: [
    ['valve0', 'throttle0', 0.14, 36, 0.693, 0.99],
    ['throttle0', 'j', 0.154, 48, 0.937, 0.985],
    ['j', 'k', 0.236, 140, 0.534, 0.8],
    ['k', 'mouth', 0.0806, 44, 0.69, 0.985],
  ],
  level: 0.055,
  levelling: 0.6,
  modes: [
    [548, 8, 1.52],
    [1140, 1.63, 2.62],
    [684, 5.84, 0.5],
    [4230, 4.23, 0.135],
  ],
  noise: {
    hiss: 0.05,
    knock: 0.598,
    pops: 0.05,
    rattle: 0.0163,
    rush: 0.035,
    ticks: 0.122,
  },
  spread: [1],
  stroke: 84,
  throttle: { closed: 0.2, open: 7.5 },
  valves: {
    exhaustArea: 7,
    exhaustCloses: 35,
    exhaustOpens: 77,
    intakeArea: 8.5,
    intakeCloses: 71,
    intakeOpens: 41,
  },
  variation: { full: 0.149, idle: 0.0664, slowing: 0.236 },
  views: {
    outside: [
      { from: 15, gain: 42, to: 4500 },
      { from: 15, gain: 38.6, to: 1180 },
      { from: 15, gain: 7.3, to: 12_000 },
    ],
    seat: [
      { from: 15, gain: 42.7, to: 1100 },
      { from: 15, gain: 78.6, to: 10_800 },
      { from: 15, gain: 3.42, to: 12_000 },
    ],
  },
  whine: { gain: 0.002, teeth: 30 },
};

export const TRIUMPH_STREET_TRIPLE: EngineFigures = {
  bore: 78,
  compression: 12.65,
  exhaust: [
    ['valve0', 'a', 0.44, 36, 0.85, 0.985],
    ['valve1', 'a', 0.43, 36, 0.85, 0.985],
    ['valve2', 'a', 0.45, 36, 0.85, 0.985],
    ['a', 'b', 0.3, 48, 0.75, 0.96],
    ['b', 'c', 0.179, 81, 0.492, 0.99],
    ['c', 'd', 0.06, 30, 0.4, 0.846],
    ['d', 'e', 0.186, 186, 0.137, 0.99],
    ['e', 'mouth', 0.0756, 37.1, 0.473, 0.868],
  ],
  firing: [0, 0.333333, 0.666667],
  idle: 1300,
  inertia: 0.03,
  intake: [
    ['valve0', 'throttle0', 0.09, 42, 0.95, 1],
    ['valve1', 'throttle1', 0.09, 42, 0.819, 1],
    ['valve2', 'throttle2', 0.09, 42, 0.85, 0.99],
    ['throttle0', 'j', 0.135, 46, 0.514, 0.99],
    ['throttle1', 'j', 0.138, 46, 0.791, 0.834],
    ['throttle2', 'k', 0.12, 46, 0.95, 1],
    ['j', 'k', 0.18, 200, 0.906, 0.93],
    ['k', 'mouth', 0.137, 62, 0.898, 0.8],
  ],
  level: 0.08,
  levelling: 0.5,
  limit: 12_650,
  modes: [
    [853, 1.5, 1.47],
    [1430, 6, 1.58],
    [3560, 6, 0.178],
    [5920, 6, 0.156],
  ],
  noise: {
    hiss: 0.0656,
    knock: 0.0433,
    pops: 0.03,
    rattle: 0.000992,
    rush: 0.08,
    ticks: 0.35,
  },
  spread: [1, 0.98, 1.015],
  stroke: 53.4,
  throttle: { closed: 0.0621, open: 14 },
  valves: {
    exhaustArea: 7,
    exhaustCloses: 35,
    exhaustOpens: 60,
    intakeArea: 9,
    intakeCloses: 65,
    intakeOpens: 35,
  },
  variation: { full: 0.0801, idle: 0.158, slowing: 0.132 },
  views: {
    outside: [
      { from: 15, gain: 91.2, to: 4740 },
      { from: 15, gain: 14.2, to: 571 },
      { from: 15, gain: 3.08, to: 4450 },
    ],
    seat: [
      { from: 15, gain: 46.6, to: 2900 },
      { from: 15, gain: 12.9, to: 4530 },
      { from: 15, gain: 1.57, to: 12_000 },
    ],
  },
  whine: { gain: 0.0012, teeth: 41 },
};

export const MAZDA_MX5: EngineFigures = {
  bore: 74.5,
  compression: 13,
  exhaust: [
    ['valve0', 'a', 0.44, 34, 0.85, 0.88],
    ['valve3', 'a', 0.41, 34, 0.95, 0.91],
    ['valve1', 'b', 0.49, 34, 0.85, 0.91],
    ['valve2', 'b', 0.48, 34, 0.85, 0.91],
    ['a', 'c', 0.5, 40, 0.8, 0.91],
    ['b', 'c', 0.5, 40, 0.8, 0.91],
    ['c', 'd', 0.374, 93.7, 0.416, 0.8],
    ['d', 'e', 0.838, 56.6, 0.95, 0.8],
    ['e', 'f', 0.421, 89.8, 0.14, 0.99],
    ['f', 'g', 0.568, 52.6, 0.93, 0.8],
    ['g', 'h', 0.823, 131, 0.0762, 0.974],
    ['h', 'mouth', 0.321, 38, 0.196, 0.6],
  ],
  firing: [0, 0.75, 0.25, 0.5],
  idle: 850,
  inertia: 0.12,
  intake: [
    ['valve0', 'j', 0.35, 36, 0.74, 0.8],
    ['valve1', 'j', 0.37, 36, 0.699, 0.947],
    ['valve2', 'k', 0.33, 36, 0.886, 0.8],
    ['valve3', 'k', 0.42, 36, 0.73, 0.8],
    ['j', 'k', 0.178, 75, 0.816, 0.99],
    ['j', 'throttle0', 0.108, 60, 0.549, 0.99],
    ['throttle0', 'l', 0.319, 60, 0.435, 1],
    ['l', 'm', 0.141, 160, 0.353, 0.951],
    ['m', 'mouth', 0.426, 55, 0.381, 0.833],
  ],
  level: 0.052,
  levelling: 0.5,
  limit: 7200,
  modes: [
    [209, 4.08, 1.42],
    [1720, 1.5, 0.8],
    [1980, 6, 0.58],
  ],
  noise: {
    hiss: 0.05,
    knock: 0.00767,
    pops: 0,
    rattle: 0.0205,
    rush: 0.023,
    ticks: 0.043,
  },
  spread: [1.03, 0.945, 1.09, 0.9],
  stroke: 85.8,
  throttle: { closed: 0.135, open: 26 },
  valves: {
    exhaustArea: 6,
    exhaustCloses: 24,
    exhaustOpens: 45,
    intakeArea: 7.5,
    intakeCloses: 65,
    intakeOpens: 10,
  },
  variation: { full: 0.05, idle: 0.102, slowing: 0.325 },
  views: {
    outside: [
      { from: 15, gain: 464, to: 5000 },
      { from: 15, gain: 32.1, to: 4350 },
      { from: 15, gain: 9.33, to: 12_000 },
    ],
    seat: [
      { from: 15, gain: 669, to: 1130 },
      { from: 150, gain: 85.5, to: 581 },
      { from: 15, gain: 4.66, to: 11_400 },
    ],
  },
  whine: { gain: 0.0004, teeth: 29 },
};

export const HONDA_E: MotorFigures = {
  carrier: { frequency: 9000, gain: 0.005, polePairs: 4 },
  level: 0.016,
  modes: [
    [300, 3, 0.8],
    [700, 3, 0.8],
    [1500, 3, 0.8],
    [3000, 3, 0.6],
    [6000, 3, 0.5],
  ],
  rattle: 4,
  tones: [
    [7.547, 0.3, 0.85],
    [8, 0.25, 0.5],
    [12, 0.12, 0.6],
    [15.09, 0.2, 0.85],
    [23, 0.35, 0.85],
    [24, 0.3, 0.6],
    [32, 0.08, 0.6],
    [46, 0.22, 0.85],
    [48, 0.3, 0.6],
    [69, 0.06, 0.85],
    [96, 0.08, 0.5],
  ],
  views: {
    outside: [
      { from: 50, gain: 1, to: 8000 },
      { from: 50, gain: 1, to: 12_000 },
    ],
    seat: [
      { from: 50, gain: 1, to: 2500 },
      { from: 50, gain: 0.3, to: 6000 },
    ],
  },
};
