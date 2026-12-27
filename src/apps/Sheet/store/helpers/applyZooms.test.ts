import { describe, expect, it } from 'vitest';

import { type Workbook } from '../../types/Workbook';
import { applyZooms } from './applyZooms';

describe('applyZooms', () => {
  it('only changes the sheets whose zoom is another one', () => {
    const workbook = {
      sheets: [{ id: 'a' }, { id: 'b', zoom: 0.85 }],
    } as unknown as Workbook;
    const [first, second] = workbook.sheets;

    expect(applyZooms(workbook, new Map([['b', 0.851]]))).toBe(workbook);

    const { sheets } = applyZooms(workbook, new Map([['a', 1.234]]));

    expect(sheets).toEqual([{ ...first, zoom: 1.23 }, second]);
    expect(sheets[1]).toBe(second);
  });
});
