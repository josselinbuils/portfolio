import { isDateFormat } from '../../../store/utils/isDateFormat';

type NumberFormat = { label: string; value: string };

const NUMBER_FORMATS: readonly NumberFormat[] = [
  { label: 'Automatic', value: 'General' },
  { label: 'Whole number', value: '#,##0' },
  { label: 'Number', value: '#,##0.00' },
  { label: 'Percent', value: '0.00%' },
  { label: 'Euro', value: '#,##0.00 "€"' },
  { label: 'Dollar', value: '"$"#,##0.00' },
  { label: 'Pound', value: '"£"#,##0.00' },
  { label: 'Date', value: 'd mmm yyyy' },
  { label: 'Long date', value: 'dddd d mmmm yyyy' },
  { label: 'ISO date', value: 'yyyy-mm-dd' },
  { label: 'Time', value: 'hh:mm' },
  { label: 'Date and time', value: 'yyyy-mm-dd hh:mm' },
  { label: 'Scientific', value: '0.00E+00' },
  { label: 'Text', value: '@' },
];

/** The usual ones, and the one of the cell if it is not one of them. */
export function getNumberFormats(format: string): {
  formats: readonly NumberFormat[];
  value: string;
} {
  // Excel writes the spaces so
  const code = format.replaceAll('\\ ', ' ');

  return NUMBER_FORMATS.some(({ value }) => value === code)
    ? { formats: NUMBER_FORMATS, value: code }
    : {
        formats: [
          {
            label: isDateFormat(format) ? 'Other date' : 'Custom',
            value: format,
          },
          ...NUMBER_FORMATS,
        ],
        value: format,
      };
}
