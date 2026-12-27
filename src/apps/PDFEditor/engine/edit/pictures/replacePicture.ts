import { type ObjectId } from '../../../types/PageObject';
import { multiply } from '../../core/geometry';
import { copyLook } from '../content/objectMemory';
import { type PageContent, readMatrix } from '../content/PageContent';
import { getPictureFrame } from '../objects/getPictureFrame';
import { createPicture } from './createPicture';
import { findPicture } from './findPicture';

/** Puts a picture in the frame of another one, whose clip and transparency are kept. */
export async function replacePicture(
  content: PageContent,
  id: ObjectId,
  file: Blob,
): Promise<void> {
  const previous = findPicture(content, id);
  const picture = await createPicture(
    content,
    file,
    getPictureFrame(
      multiply(readMatrix(content.pdfium, previous), content.page.matrix),
    ),
    true,
  );

  copyLook(content.pdfium, previous, picture);
  content.setReplacedId([previous], [picture]);
  content.change(
    content
      .readObjects()
      .map((object) => (object === previous ? picture : object)),
  );
}
