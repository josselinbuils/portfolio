import { type Ship } from '../../../interfaces';
import { CELL_SIZE } from '../../helpers/layout';

export type Warship = {
  /** What is on the hull. */
  deck: string;
  hull: string;
};

const CARRIER: Warship = {
  deck: `M 8 10.5 H 16 M 21 10.4 H 29 M 34 10.2 H 42 M 47 10 H 55 M 60 9.8 H 68 M 73 9.6 H 81 ${getBridge(50, 14, 13.5, 3)}`,
  hull: 'M 2.5 5 L 10 3 H 80 L 97 7.5 V 12 L 86 17 H 12 L 2.5 14.5 Z',
};

const SUBMARINE: Warship = {
  deck: `${getBridge(30, 10, 8, 4)} M 45 10 H 51 M 12 10 H 22`,
  hull: 'M 3 10 L 5 4.5 H 9 L 10.5 7 L 16 6 H 48 Q 58 6 58 10 Q 58 14 48 14 H 16 L 10.5 13 L 9 15.5 H 5 Z',
};

/** Ships which only differ by their size and their deck. */
const DECKS: Record<number, string> = {
  2: `${getBridge(9, 9)} ${getTurret(25, 7)}`,
  3: `${getTurret(11, -6)} ${getBridge(20, 14)} ${getTurret(42, 8)}`,
  4: `${getTurret(14, -8)} ${getBridge(24, 16)} ${getTurret(47, 8)} ${getTurret(61, 9)}`,
};

/** @returns The drawing of a ship seen from above, its bow on the right. */
export function getWarship(fleet: Ship[], index: number): Warship {
  const { size } = fleet[index];

  if (size === 5) {
    return CARRIER;
  }
  if (size === 3 && fleet.findIndex((ship) => ship.size === 3) !== index) {
    return SUBMARINE;
  }
  const length = size * CELL_SIZE;

  return {
    deck: DECKS[size],
    hull: `M 4 4.5 H ${length - 17} Q ${length - 8} 5 ${length - 2} 10 Q ${length - 8} 15 ${length - 17} 15.5 H 4 Q 1.5 10 4 4.5 Z`,
  };
}

function getBridge(x: number, length: number, y = 7, width = 6): string {
  return `M ${x} ${y} h ${length} v ${width} h ${-length} Z`;
}

/** @param gunLength Negative for guns towards the stern. */
function getTurret(x: number, gunLength: number): string {
  return `M ${x - 3} 10 a 3 3 0 1 0 6 0 a 3 3 0 1 0 -6 0 M ${x} 9 h ${gunLength} M ${x} 11 h ${gunLength}`;
}
