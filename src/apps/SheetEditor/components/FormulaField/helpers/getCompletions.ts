import { FUNCTIONS } from '../../../formulas/FUNCTIONS';
import { type Workbook } from '../../../types/Workbook';

export type Completion = { help: string; name: string; text: string };

/** Names of the document and functions that start as what is typed. */
export function getCompletions(
  { names, tables }: Workbook,
  typedName: string,
): Completion[] {
  const isMatching = ({ name }: { name: string }) =>
    name.toUpperCase().startsWith(typedName) && !name.startsWith('_xl');
  const completions = [
    ...names.filter(isMatching).map(({ formula, name }) => ({
      help: formula,
      name,
      text: name,
    })),
    ...tables
      .filter(isMatching)
      .map(({ name }) => ({ help: 'Table', name, text: name })),
    ...FUNCTIONS.filter(isMatching).map(({ help, name }) => ({
      help,
      name,
      text: `${name}(`,
    })),
  ];

  // Nothing is left to complete
  return completions.some(({ text }) => text.toUpperCase() === typedName)
    ? []
    : completions;
}
