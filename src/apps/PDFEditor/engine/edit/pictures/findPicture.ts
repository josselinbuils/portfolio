import { type ObjectId } from '../../../types/PageObject';
import { type PageObjectHandle } from '../../core/handles';
import { OBJECT_TYPE, type PageContent } from '../content/PageContent';

export function findPicture(
  content: PageContent,
  id: ObjectId,
): PageObjectHandle {
  const picture = content
    .readObjects()
    .find(
      (object) =>
        content.getId(object) === id &&
        content.pdfium.FPDFPageObj_GetType(object) === OBJECT_TYPE.picture,
    );

  if (!picture) {
    throw new Error('Select a picture first.');
  }
  return picture;
}
