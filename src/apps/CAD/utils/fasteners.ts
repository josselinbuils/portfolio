import { type ScrewHead, type ThreadSize } from '../types/Feature';
import { type Screw, SCREWS } from './screws';
import { getPitch } from './threads';

/** In millimetres. */
type Fastener = Screw & {
  /** ISO 7380 starts at M3. */
  button?: { height: number; width: number };
  /** Holes that the screw goes through, close, normal and loose: ISO 273. */
  clearance: [number, number, number];
  /** Height of a hexagonal head, which is as wide as the nut: ISO 4017. */
  hexagon: number;
  /** Width of the socket of each head. */
  keys: { button?: number; cap: number; countersunk: number };
  /** The shortest and the longest screws of each standard. */
  lengths: Partial<Record<ScrewHead, [number, number]>>;
  /** ISO 7089. */
  washer: { height: number; hole: number; width: number };
};

export const FASTENERS: Record<ThreadSize, Fastener> = {
  M2: {
    ...SCREWS.M2,
    clearance: [2.2, 2.4, 2.6],
    hexagon: 1.4,
    keys: { cap: 1.5, countersunk: 1.3 },
    lengths: { cap: [3, 20], countersunk: [4, 20], hex: [4, 20] },
    washer: { height: 0.3, hole: 2.2, width: 5 },
  },
  'M2.5': {
    ...SCREWS['M2.5'],
    clearance: [2.7, 2.9, 3.1],
    hexagon: 1.7,
    keys: { cap: 2, countersunk: 1.5 },
    lengths: { cap: [4, 25], countersunk: [5, 25], hex: [5, 25] },
    washer: { height: 0.5, hole: 2.7, width: 6 },
  },
  M3: {
    ...SCREWS.M3,
    button: { height: 1.65, width: 5.7 },
    clearance: [3.2, 3.4, 3.6],
    hexagon: 2,
    keys: { button: 2, cap: 2.5, countersunk: 2 },
    lengths: {
      button: [5, 30],
      cap: [5, 30],
      countersunk: [8, 30],
      hex: [6, 30],
    },
    washer: { height: 0.5, hole: 3.2, width: 7 },
  },
  M4: {
    ...SCREWS.M4,
    button: { height: 2.2, width: 7.6 },
    clearance: [4.3, 4.5, 4.8],
    hexagon: 2.8,
    keys: { button: 2.5, cap: 3, countersunk: 2.5 },
    lengths: {
      button: [6, 50],
      cap: [6, 40],
      countersunk: [8, 40],
      hex: [8, 40],
    },
    washer: { height: 0.8, hole: 4.3, width: 9 },
  },
  M5: {
    ...SCREWS.M5,
    button: { height: 2.75, width: 9.5 },
    clearance: [5.3, 5.5, 5.8],
    hexagon: 3.5,
    keys: { button: 3, cap: 4, countersunk: 3 },
    lengths: {
      button: [6, 60],
      cap: [8, 50],
      countersunk: [8, 50],
      hex: [10, 50],
    },
    washer: { height: 1, hole: 5.3, width: 10 },
  },
  M6: {
    button: { height: 3.3, width: 10.5 },
    clearance: [6.4, 6.6, 7],
    countersunk: 13.44,
    cylinder: { height: 6, width: 10 },
    diameter: 6,
    hexagon: 4,
    insert: { diameter: 8, length: 12.7 },
    keys: { button: 4, cap: 5, countersunk: 4 },
    lengths: {
      button: [8, 60],
      cap: [10, 60],
      countersunk: [8, 60],
      hex: [12, 60],
    },
    nut: { height: 5.2, width: 10 },
    washer: { height: 1.6, hole: 6.4, width: 12 },
  },
  M8: {
    button: { height: 4.4, width: 14 },
    clearance: [8.4, 9, 10],
    countersunk: 17.92,
    cylinder: { height: 8, width: 13 },
    diameter: 8,
    hexagon: 5.3,
    insert: { diameter: 9.6, length: 12.7 },
    keys: { button: 5, cap: 6, countersunk: 5 },
    lengths: {
      button: [10, 80],
      cap: [12, 80],
      countersunk: [10, 80],
      hex: [16, 80],
    },
    nut: { height: 6.8, width: 13 },
    washer: { height: 1.6, hole: 8.4, width: 16 },
  },
};

export const THREADS = Object.keys(FASTENERS) as ThreadSize[];

const HEAD_STANDARDS: Record<ScrewHead, string> = {
  button: 'ISO 7380',
  cap: 'ISO 4762',
  countersunk: 'ISO 10642',
  hex: 'ISO 4017',
};

/** ISO 888. */
const LENGTHS = [
  3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80,
];

/** One of the parts that a screw is put with. */
export type FastenerPart = (
  | { head: ScrewHead; kind: 'screw'; length: number }
  | { kind: 'insert'; width: number }
  | { kind: 'nut' | 'washer' }
) & { thread: ThreadSize };

/** Up to its sharp edge for a countersunk head. Undefined when there is no such screw. */
export function getHeadSizes(
  thread: ThreadSize,
  head: ScrewHead,
): { height: number; width: number } | undefined {
  const { button, countersunk, cylinder, diameter, hexagon, nut } =
    FASTENERS[thread];

  return {
    button,
    cap: cylinder,
    // Its sides make an angle of 90 degrees
    countersunk: { height: (countersunk - diameter) / 2, width: countersunk },
    hex: { height: hexagon, width: nut.width },
  }[head];
}

export function getLengths(thread: ThreadSize, head: ScrewHead): number[] {
  const [min, max] = FASTENERS[thread].lengths[head] ?? [0, 0];

  return LENGTHS.filter((length) => length >= min && length <= max);
}

export function getPartName(part: FastenerPart): string {
  const { kind, thread } = part;

  switch (kind) {
    case 'insert':
      return `Insert ${thread} × ${FASTENERS[thread].insert.length}`;
    case 'nut':
      return `ISO 4032 ${thread}`;
    case 'screw':
      return `${HEAD_STANDARDS[part.head]} ${thread} × ${part.length}`;
    case 'washer':
      return `ISO 7089 ${thread}`;
  }
}

/** Of the coarse thread. */
export function getScrewPitch(thread: ThreadSize): number {
  return getPitch(FASTENERS[thread].diameter);
}

/** Whether a name is one of a part, with a number when several ones have the same. */
export function isPartName(name: string): boolean {
  return /^(ISO \d+|Insert) M[\d.]+( × [\d.]+)?( \(\d+\))?$/.test(name);
}
