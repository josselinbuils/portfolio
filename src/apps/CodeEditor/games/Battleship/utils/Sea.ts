import { type Position } from '@/platform/interfaces/Position';

import { FLEET_SIZES, SEA_SIZE } from '../constants';
import { type Mark, type Ship } from '../interfaces';

/** Where a player hides a fleet, with the shots of the other one. */
export class Sea {
  readonly fleet: Ship[];
  readonly marks: Mark[][] = Array.from({ length: SEA_SIZE }, () =>
    Array<Mark>(SEA_SIZE).fill(''),
  );
  private readonly ships: Position<number>[][] = [];

  /** @throws When the fleet is illegal. */
  constructor(fleet: Ship[]) {
    // The code of the user can send anything
    const sizes = Array.isArray(fleet)
      ? (fleet as (Ship | null | undefined)[]).map((ship) => ship?.size)
      : [];

    if (sizes.toSorted((a = 0, b = 0) => b - a).join() !== FLEET_SIZES.join()) {
      throw new Error(
        `The fleet must have ships of sizes ${FLEET_SIZES.join(', ')}, not ${sizes.join(', ') || 'none'}.`,
      );
    }
    for (const ship of fleet) {
      const cells = getShipCells(ship);
      const overlap = cells.find((cell) => this.findShip(cell));

      if (!cells.every((cell) => this.getMark(cell) !== undefined)) {
        throw new Error(
          `The ship of size ${ship.size} in position ${describe(ship)} is not in the grid.`,
        );
      }
      if (overlap) {
        throw new Error(`Two ships are in position ${describe(overlap)}.`);
      }
      this.ships.push(cells);
    }
    // The code of the user can not change it afterwards
    this.fleet = fleet.map(({ size, vertical, x, y }) => ({
      size,
      vertical: !!vertical,
      x,
      y,
    }));
  }

  getSizesAfloat(): number[] {
    return this.ships
      .filter(([{ x, y }]) => this.marks[y][x] !== 'sunk')
      .map(({ length }) => length);
  }

  /** @throws When the shot is illegal. */
  shoot(position: Position<number>): Mark {
    const mark = this.getMark(position);

    if (mark !== '') {
      throw new Error(
        mark === undefined
          ? `There is no cell in position ${describe(position)}.`
          : `You have already shot in position ${describe(position)}.`,
      );
    }
    const ship = this.findShip(position);

    this.setMark(position, ship ? 'hit' : 'miss');

    if (ship?.every((cell) => this.getMark(cell) === 'hit')) {
      ship.forEach((cell) => this.setMark(cell, 'sunk'));
    }
    return this.marks[position.y][position.x];
  }

  private findShip({ x, y }: Position<number>): Position<number>[] | undefined {
    return this.ships.find((cells) =>
      cells.some((cell) => cell.x === x && cell.y === y),
    );
  }

  private getMark({ x, y }: Position<number>): Mark | undefined {
    return Number.isInteger(x) && Number.isInteger(y)
      ? (this.marks[y] as Mark[] | undefined)?.[x]
      : undefined;
  }

  private setMark({ x, y }: Position<number>, mark: Mark): void {
    this.marks[y][x] = mark;
  }
}

function describe({ x, y }: Position<number>): string {
  return `{ x: ${x}, y: ${y} }`;
}

function getShipCells({ size, vertical, x, y }: Ship): Position<number>[] {
  return Array.from({ length: size }, (_, index) =>
    vertical ? { x, y: y + index } : { x: x + index, y },
  );
}
