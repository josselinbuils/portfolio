import { describe, expect, it } from 'vitest';

import { type CellValue } from '../../types/Workbook';
import { createSeries } from './createSeries';

describe('createSeries', () => {
  function getNext(values: CellValue[], format = 'General') {
    const getValue = createSeries(values, { format, usesDates1904: false });

    return (
      getValue && [
        getValue(values.length),
        getValue(values.length + 1),
        getValue(-1),
      ]
    );
  }

  it('continues numbers with a step', () => {
    expect(getNext([0.1, 0.2])).toEqual([0.3, 0.4, 0]);
    expect(getNext([1, 2, 4])?.[0]).toBeCloseTo(5.3333, 3);
  });

  it('repeats a single number, but not a date', () => {
    expect(getNext([5])).toBeUndefined();
    expect(getNext([45000], 'm/d/yy')).toEqual([45001, 45002, 44999]);
    expect(getNext([0.375], 'h:mm')?.[0]).toBeCloseTo(10 / 24, 10);
  });

  it('continues dates by months and years', () => {
    const getDays = (...dates: string[]) =>
      dates.map((date) => Date.parse(date) / 86_400_000 + 25_569);

    expect(getNext(getDays('2024-01-01', '2024-02-01'), 'd-mmm')).toEqual(
      getDays('2024-03-01', '2024-04-01', '2023-12-01'),
    );
    expect(getNext(getDays('2023-01-31', '2023-02-28'), 'd-mmm')).toEqual(
      getDays('2023-03-31', '2023-04-30', '2022-12-31'),
    );
    expect(getNext(getDays('2022-01-01', '2023-01-01'), 'yyyy')).toEqual(
      getDays('2024-01-01', '2025-01-01', '2021-01-01'),
    );
    expect(getNext(getDays('2024-01-01', '2024-01-08'), 'd-mmm')).toEqual(
      getDays('2024-01-15', '2024-01-22', '2023-12-25'),
    );
  });

  it('continues the texts that end with a number', () => {
    expect(getNext(['Day 1'])).toEqual(['Day 2', 'Day 3', 'Day 0']);
    expect(getNext(['A08', 'A10'])).toEqual(['A12', 'A14', 'A06']);
  });

  it('continues the days and the months', () => {
    expect(getNext(['Friday'])).toEqual(['Saturday', 'Sunday', 'Thursday']);
    expect(getNext(['Jan', 'Mar'])).toEqual(['May', 'Jul', 'Nov']);
  });

  it('repeats the rest', () => {
    expect(getNext(['Rent'])).toBeUndefined();
    expect(getNext(['Rent', 3])).toBeUndefined();
  });
});
