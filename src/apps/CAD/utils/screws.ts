import {
  type FeatureOf,
  type HoleKind,
  type ScrewSize,
} from '../types/Feature';

/** In millimetres. */
export type Screw = {
  /** Diameter of a countersunk head, up to its sharp edge: ISO 10642. */
  countersunk: number;
  /** Largest cylindrical head: ISO 4762. */
  cylinder: { height: number; width: number };
  diameter: number;
  /** Hole that the makers of brass inserts ask for, and length of the insert. */
  insert: { diameter: number; length: number };
  /** Largest nut, between two flat sides: ISO 4032. */
  nut: { height: number; width: number };
};

type HoleSettings = Omit<FeatureOf<'hole'>, 'holes' | 'id' | 'name'>;

/** Space under an insert for the plastic it pushes away. */
const INSERT_MARGIN = 1;

export const SCREWS: Record<ScrewSize, Screw> = {
  M2: {
    countersunk: 4.7,
    cylinder: { height: 2, width: 3.8 },
    diameter: 2,
    insert: { diameter: 3.2, length: 4 },
    nut: { height: 1.6, width: 4 },
  },
  'M2.5': {
    countersunk: 5.88,
    cylinder: { height: 2.5, width: 4.5 },
    diameter: 2.5,
    insert: { diameter: 4, length: 5.7 },
    nut: { height: 2, width: 5 },
  },
  M3: {
    countersunk: 6.72,
    cylinder: { height: 3, width: 5.5 },
    diameter: 3,
    insert: { diameter: 4, length: 5.7 },
    nut: { height: 2.4, width: 5.5 },
  },
  M4: {
    countersunk: 8.96,
    cylinder: { height: 4, width: 7 },
    diameter: 4,
    insert: { diameter: 5.6, length: 8.1 },
    nut: { height: 3.2, width: 7 },
  },
  M5: {
    countersunk: 11.2,
    cylinder: { height: 5, width: 8.5 },
    diameter: 5,
    insert: { diameter: 6.4, length: 9.5 },
    nut: { height: 4.7, width: 8 },
  },
};

/** The depth follows the insert, as long as the user has not set another one. */
export function changeHoles<Settings extends HoleSettings>(
  settings: Settings,
  change: { kind: HoleKind } | { screw: ScrewSize },
): Settings {
  const changed = { ...settings, ...change };
  const isInsert = changed.kind === 'insert';
  const wasInsert = settings.kind === 'insert';

  return {
    ...changed,
    ...(isInsert &&
      (!wasInsert || settings.depth === getInsertDepth(settings.screw)) && {
        depth: getInsertDepth(changed.screw),
      }),
    ...(isInsert !== wasInsert && { throughAll: !isInsert }),
  };
}

/** Of what a hole takes on the face. */
export function getHoleRadius(settings: HoleSettings): number {
  const { diameter, head } = getHoleSizes(settings);

  return (head?.width ?? diameter) / 2;
}

/** Size of the hole, and of the place for the head or for the nut when there is one. */
export function getHoleSizes({ kind, play, screw }: HoleSettings): {
  diameter: number;
  head?: { depth: number; width: number };
} {
  const { countersunk, cylinder, insert, nut, ...size } = SCREWS[screw];
  const diameter = size.diameter + play;

  switch (kind) {
    case 'counterbore':
    case 'nut': {
      const { height, width } = kind === 'nut' ? nut : cylinder;
      return { diameter, head: { depth: height + play, width: width + play } };
    }
    case 'countersunk':
      // The sides of the head make an angle of 90 degrees
      return {
        diameter,
        head: {
          depth: (countersunk - size.diameter) / 2,
          width: countersunk + play,
        },
      };
    case 'insert':
      return { diameter: insert.diameter };
    case 'plain':
      return { diameter };
  }
}

function getInsertDepth(screw: ScrewSize): number {
  return SCREWS[screw].insert.length + INSERT_MARGIN;
}
