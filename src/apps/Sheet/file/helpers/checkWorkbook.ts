import { type OpenedFile } from '../../types/OpenedFile';
import { type Sheet, type Workbook } from '../../types/Workbook';

const MAX_NAME_LENGTH = 31;
const REFUSED_NAME = /[*/:?[\\\]]|^'|'$/;

/** Refuses what would make a file that Excel cannot open, or that lost something. */
export function checkWorkbook(file: OpenedFile, { sheets }: Workbook): void {
  const names = new Set<string>();

  file.workbook.sheets.forEach(({ id, name }) => {
    const limit = file.limits?.get(id)?.remove;

    if (limit && sheets.every((sheet) => sheet.id !== id)) {
      throw new Error(`${name}: ${limit}`);
    }
  });

  sheets.forEach((sheet) => {
    const { changes = [], id, name } = sheet;
    const origin = findOrigin(sheet, file);
    const limits = file.limits?.get(origin?.id ?? '');
    const limit =
      origin && origin.id !== id
        ? limits?.duplicate
        : changes.length > 0
          ? limits?.structure
          : undefined;

    if (limit) {
      throw new Error(`${name}: ${limit}`);
    }
    if (
      name !== origin?.name &&
      (name.trim() === '' ||
        name.length > MAX_NAME_LENGTH ||
        REFUSED_NAME.test(name))
    ) {
      throw new Error(
        `“${name}” cannot be the name of a sheet: it needs 1 to ${MAX_NAME_LENGTH} characters, without * / : ? [ ] \\.`,
      );
    }
    if (names.has(name.toLowerCase())) {
      throw new Error(`Two sheets are named “${name}”.`);
    }
    names.add(name.toLowerCase());
  });

  if (sheets.every(({ isHidden }) => isHidden)) {
    throw new Error('A file needs at least one visible sheet.');
  }
}

/** Sheet of the file that a sheet comes from: itself, or the one that was duplicated. */
export function findOrigin(
  { id, objects, originId }: Sheet,
  { workbook }: OpenedFile,
): Sheet | undefined {
  return (
    workbook.sheets.find((sheet) => sheet.id === id) ??
    workbook.sheets.find(
      (sheet) => sheet.id === originId || sheet.objects === objects,
    )
  );
}
