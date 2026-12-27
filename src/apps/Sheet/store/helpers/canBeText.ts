import { type Workbook } from '../../types/Workbook';

/** Whether a text file can hold everything that a document has. */
export function canBeText({ sheets, styles }: Workbook): boolean {
  const [{ conditionalFormats, merges, objects, rows, validations }] = sheets;
  const plainStyle = getLook(styles[0]);

  return (
    sheets.length === 1 &&
    conditionalFormats.length === 0 &&
    validations.length === 0 &&
    merges.length === 0 &&
    objects.length === 0 &&
    rows
      .values()
      .every(({ cells }) =>
        cells
          .values()
          .every(
            ({ formula, styleIndex }) =>
              formula === undefined &&
              getLook(styles[styleIndex]) === plainStyle,
          ),
      )
  );
}

function getLook({ format, ...style }: Workbook['styles'][number]): string {
  return JSON.stringify(style);
}
