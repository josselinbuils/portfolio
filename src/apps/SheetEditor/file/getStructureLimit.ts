import { type OpenedFile } from '../types/OpenedFile';

/** Why rows and columns cannot be added to a sheet or removed from it without damaging the file. */
export function getStructureLimit(
  { limits }: OpenedFile,
  sheetId: string,
): string | undefined {
  return limits?.get(sheetId)?.structure;
}
