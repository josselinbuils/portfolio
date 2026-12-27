import { getPage, getPageValue } from './getPage';
import { type ObjectFile } from './ObjectFile';
import { PDFReference, writePDFValue } from './parsePDFValue';

/**
 * PDFium writes the pictures that are inside the content of a page as objects
 * of their own, in which the name that the page gives to a colour space means
 * nothing. Returns whether something was changed.
 */
export function resolveColorSpaces(file: ObjectFile, pages: number[]): boolean {
  const isEncrypted = file.trailer.has('Encrypt');
  let isChanged = false;

  for (const number of pages) {
    const resources = file.getDictionary(
      getPageValue(file, getPage(file, number), 'Resources'),
    );
    const colorSpaces = file.getDictionary(resources?.get('ColorSpace'));

    file.getDictionary(resources?.get('XObject'))?.forEach((value) => {
      const picture = file.getDictionary(value);
      const name = picture?.get('ColorSpace');
      const colorSpace =
        typeof name === 'string' ? colorSpaces?.get(name.slice(1)) : undefined;

      if (colorSpace !== undefined) {
        // Its texts are only right in the object they are in
        if (
          isEncrypted &&
          !(colorSpace instanceof PDFReference) &&
          /[(<]/.test(writePDFValue(colorSpace))
        ) {
          throw new Error(
            'The pictures of a changed page cannot be written in this protected file.',
          );
        }
        picture?.set('ColorSpace', colorSpace);
        isChanged = true;
      }
    });
  }
  return isChanged;
}
