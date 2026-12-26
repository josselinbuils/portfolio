import { describe, expect, it } from 'vitest';

import { moveReferences } from './moveCells';

describe('moveReferences', () => {
  // B2:B3 of Costs goes to D5
  const move = {
    distance: { columns: 2, rows: 3 },
    range: { bottom: 2, left: 1, right: 1, top: 1 },
    sourceName: 'Costs',
    targetName: 'Costs',
  };

  it('follows the cells that moved', () => {
    expect(moveReferences('SUM($B$2:B3)+B4', 'Costs', 'Costs', move)).toBe(
      'SUM($D$5:D6)+B4',
    );
    expect(moveReferences('costs!B2+B2', 'Trip', 'Trip', move)).toBe(
      'Costs!D5+B2',
    );
  });

  it('names the sheets when the cells go to another one', () => {
    const moveToSheet = { ...move, targetName: 'My trip' };

    // In a cell that does not move
    expect(moveReferences('B2+C1', 'Costs', 'Costs', moveToSheet)).toBe(
      "'My trip'!D5+C1",
    );
    // In a cell that moves too
    expect(moveReferences('B2+C1', 'Costs', 'My trip', moveToSheet)).toBe(
      'D5+Costs!C1',
    );
  });
});
