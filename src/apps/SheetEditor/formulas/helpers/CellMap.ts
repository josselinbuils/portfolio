/** Something by row and column. The rows are small enough to be fast keys, unlike a number for both. */
export class CellMap<T> {
  readonly columns = new Map<number, Map<number, T>>();

  delete(row: number, column: number): void {
    const rows = this.columns.get(column);

    if (rows?.delete(row) && rows.size === 0) {
      this.columns.delete(column);
    }
  }

  get(row: number, column: number): T | undefined {
    return this.columns.get(column)?.get(row);
  }

  set(row: number, column: number, item: T): void {
    const rows = this.columns.get(column);

    if (rows) {
      rows.set(row, item);
    } else {
      this.columns.set(column, new Map([[row, item]]));
    }
  }
}
