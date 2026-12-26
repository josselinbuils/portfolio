import { DEFINITIONS } from './functions/getFunction';

/** Functions written with a sign, @ and #. */
const OPERATORS = new Set(['ANCHORARRAY', 'SINGLE']);

/** What can be typed in a formula, in alphabetical order. */
export const FUNCTIONS = [...DEFINITIONS]
  .filter(([name]) => !OPERATORS.has(name))
  .map(([name, { help, parameters }]) => ({ help, name, parameters }))
  .sort((first, second) => (first.name < second.name ? -1 : 1));
