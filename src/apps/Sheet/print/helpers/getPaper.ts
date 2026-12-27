/** In inches, upright. */
export type Paper = { height: number; width: number };

const A4 = { height: 11.6929, width: 8.2677 };
const LETTER = { height: 11, width: 8.5 };
const LETTER_REGIONS = new Set([
  'CA',
  'CL',
  'CO',
  'CR',
  'GT',
  'MX',
  'PA',
  'PH',
  'PR',
  'SV',
  'US',
  'VE',
]);
/** By code of the files. */
const PAPERS = new Map<number | undefined, Paper>([
  [1, LETTER],
  [3, { height: 17, width: 11 }],
  [5, { height: 14, width: 8.5 }],
  [8, { height: 16.5354, width: 11.6929 }],
  [9, A4],
  [11, { height: 8.2677, width: 5.8268 }],
]);

/** The usual one where the visitor is when the file does not tell. */
export function getPaper(code: number | undefined): Paper {
  const { region = '' } = new Intl.Locale(navigator.language).maximize();

  return PAPERS.get(code) ?? (LETTER_REGIONS.has(region) ? LETTER : A4);
}
